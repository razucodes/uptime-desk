import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/server/app.ts'
import { connect, migrate } from '../src/server/db.ts'
import { claimDue, deleteOldChecks, recordCheck } from '../src/server/monitors.ts'
import { startScheduler } from '../src/server/scheduler.ts'
import { startTarget } from './target.ts'

// These tests empty the tables, so they only ever use the separate test database.
const db = connect(process.env.TEST_DATABASE_URL ?? 'postgres://uptime:uptime@localhost:5435/uptime_test')
const token = 'test-token-for-the-api-tests'
const app = buildApp(db, { adminToken: token })
const admin = { authorization: `Bearer ${token}` }
let target: Awaited<ReturnType<typeof startTarget>>

beforeAll(() => migrate(db))
beforeEach(async () => {
  await db.query('TRUNCATE monitors RESTART IDENTITY CASCADE')
  target = await startTarget()
})
afterEach(() => target.close())
afterAll(async () => {
  await app.close()
  await db.end()
})

const add = (payload: object = { name: 'Target', url: target.url }) =>
  app.inject({ method: 'POST', url: '/api/monitors', headers: admin, payload })
const checkNow = () => app.inject({ method: 'POST', url: '/api/monitors/1/check', headers: admin })
const status = async () => (await app.inject('/api/status')).json()

test.each([undefined, 'Bearer wrong', token])('refuses changes with authorization %s', async (authorization) => {
  const response = await app.inject({
    method: 'POST', url: '/api/monitors', payload: { name: 'x', url: target.url },
    headers: authorization ? { authorization } : {},
  })
  expect(response.statusCode).toBe(401)
  expect((await status()).monitors).toEqual([])
})

test.each([
  { name: '', url: 'https://example.com' },
  { name: 'x', url: 'not a url' },
  { name: 'x', url: 'file:///etc/passwd' },
  { name: 'x', url: 'https://example.com', intervalSeconds: 1 },
])('rejects bad input %#', async (payload) => {
  expect((await add(payload)).statusCode).toBe(400)
})

test('the same URL cannot be added twice', async () => {
  expect((await add()).statusCode).toBe(201)
  expect((await add()).statusCode).toBe(409)
})

test('an outage opens one incident, and recovery resolves it', async () => {
  await add()
  await checkNow()
  target.status = 503
  for (let i = 0; i < 4; i++) await checkNow()

  let body = await status()
  expect(body.monitors[0]).toMatchObject({ status: 'down', uptime_24h: 20 })
  expect(body.incidents).toHaveLength(1)
  expect(body.incidents[0]).toMatchObject({ cause: 'HTTP 503', resolved_at: null })

  target.status = 200
  await checkNow()
  body = await status()
  expect(body.monitors[0].status).toBe('up')
  expect(body.incidents[0].resolved_at).not.toBeNull()
})

test('results saved at the same moment are all counted and open one incident', async () => {
  await add()
  const failure = { ok: false, statusCode: null, responseMs: 5, error: 'ECONNREFUSED' }
  await Promise.all(Array.from({ length: 6 }, () => recordCheck(db, 1, failure)))
  const { rows } = await db.query('SELECT consecutive_failures FROM monitors')
  expect(rows[0].consecutive_failures).toBe(6)
  expect((await status()).incidents).toHaveLength(1)
})

test('two servers claiming work at once never take the same monitor', async () => {
  for (let i = 0; i < 10; i++) await add({ name: `m${i}`, url: `${target.url}${i}` })
  const [a, b] = await Promise.all([claimDue(db, 5), claimDue(db, 5)])
  const ids = [...a, ...b].map((monitor) => monitor.id)
  expect(new Set(ids).size).toBe(ids.length)
  expect(ids.length + (await claimDue(db, 10)).length).toBe(10)
})

test('paused monitors are not claimed', async () => {
  await add()
  await app.inject({ method: 'PATCH', url: '/api/monitors/1', headers: admin, payload: { paused: true } })
  expect(await claimDue(db)).toEqual([])
})

test('the scheduler checks a new monitor by itself', async () => {
  await add()
  const stop = startScheduler(db, { error: (details) => { throw details } })
  await expect.poll(async () => (await status()).monitors[0].status, { timeout: 8_000 }).toBe('up')
  await stop()
}, 15_000)

test('clean-up removes only old checks', async () => {
  await add()
  await checkNow()
  await db.query(`INSERT INTO checks (monitor_id, ok, response_ms, checked_at) VALUES (1, true, 1, now() - interval '31 days')`)
  expect(await deleteOldChecks(db)).toBe(1)
  expect((await status()).monitors[0].recent).toHaveLength(1)
})

test('removing a monitor removes its history, and unknown ids are 404', async () => {
  await add()
  await checkNow()
  const remove = () => app.inject({ method: 'DELETE', url: '/api/monitors/1', headers: admin })
  expect((await remove()).statusCode).toBe(204)
  expect((await remove()).statusCode).toBe(404)
  expect((await db.query('SELECT 1 FROM checks')).rowCount).toBe(0)
})

test('health and metrics answer without a token', async () => {
  expect((await app.inject('/healthz')).json()).toEqual({ status: 'ok' })
  expect((await app.inject('/metrics')).body).toContain('uptime_checks_total')
})
