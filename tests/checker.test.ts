import { afterEach, beforeEach, expect, test } from 'vitest'
import { checkUrl } from '../src/server/checker.ts'
import { startTarget } from './target.ts'

let target: Awaited<ReturnType<typeof startTarget>>
beforeEach(async () => { target = await startTarget() })
afterEach(() => target.close())

test('a 200 answer is up', async () => {
  expect(await checkUrl(target.url)).toMatchObject({ ok: true, statusCode: 200, error: null })
})

test('a 500 answer is down', async () => {
  target.status = 500
  expect(await checkUrl(target.url)).toMatchObject({ ok: false, statusCode: 500, error: 'HTTP 500' })
})

test('a site that never answers times out', async () => {
  target.hang = true
  expect(await checkUrl(target.url, 100)).toMatchObject({ ok: false, statusCode: null, error: 'No answer within 0.1s' })
})

test('a refused connection reports the reason', async () => {
  target.close()
  expect(await checkUrl(target.url)).toMatchObject({ ok: false, error: 'ECONNREFUSED' })
})
