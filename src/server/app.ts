import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Db } from './db.ts'
import { registry } from './metrics.ts'
import {
  createMonitor,
  deleteMonitor,
  findMonitor,
  recentIncidents,
  runCheck,
  setPaused,
  statusSummary,
} from './monitors.ts'

const newMonitor = z.object({
  name: z.string().trim().min(1).max(80),
  url: z.url({ protocol: /^https?$/ }),
  intervalSeconds: z.number().int().min(30).max(3600).default(60),
})
const pauseBody = z.object({ paused: z.boolean() })
const idParam = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) })

const sha256 = (value: string) => createHash('sha256').update(value).digest()

export function buildApp(db: Db, options: { adminToken: string; logger?: boolean }) {
  const app = Fastify({ logger: options.logger ?? false })
  const expected = sha256(`Bearer ${options.adminToken}`)

  /** Hashing gives equal lengths, and the constant-time compare leaks no timing hints. */
  async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
    if (!timingSafeEqual(sha256(request.headers.authorization ?? ''), expected)) {
      return reply.code(401).send({ error: 'A valid admin token is required' })
    }
  }

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof z.ZodError) {
      return reply.code(400).send({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') })
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status < 500) return reply.code(status).send({ error: (error as Error).message })
    request.log.error(error)
    return reply.code(500).send({ error: 'Something went wrong' })
  })

  // --- Public, read-only ---

  app.get('/api/status', async () => {
    const [monitors, incidents] = await Promise.all([statusSummary(db), recentIncidents(db)])
    return { monitors, incidents }
  })

  app.get('/healthz', async (request, reply) => {
    try {
      await db.query('SELECT 1')
      return { status: 'ok' }
    } catch (error) {
      request.log.error(error)
      return reply.code(503).send({ status: 'database unavailable' })
    }
  })

  app.get('/metrics', async (_request, reply) => {
    return reply.type(registry.contentType).send(await registry.metrics())
  })

  // --- Admin only ---

  app.post('/api/monitors', { preHandler: requireAdmin }, async (request, reply) => {
    const monitor = await createMonitor(db, newMonitor.parse(request.body))
    if (!monitor) return reply.code(409).send({ error: 'That URL is already being watched' })
    return reply.code(201).send(monitor)
  })

  app.patch('/api/monitors/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const { id } = idParam.parse(request.params)
    const monitor = await setPaused(db, id, pauseBody.parse(request.body).paused)
    return monitor ?? reply.code(404).send({ error: 'Monitor not found' })
  })

  app.post('/api/monitors/:id/check', { preHandler: requireAdmin }, async (request, reply) => {
    const monitor = await findMonitor(db, idParam.parse(request.params).id)
    if (!monitor) return reply.code(404).send({ error: 'Monitor not found' })
    return runCheck(db, monitor)
  })

  app.delete('/api/monitors/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const deleted = await deleteMonitor(db, idParam.parse(request.params).id)
    return deleted ? reply.code(204).send() : reply.code(404).send({ error: 'Monitor not found' })
  })

  // In production this server also serves the built React page.
  const webFolder = fileURLToPath(new URL('../../dist', import.meta.url))
  if (existsSync(webFolder)) app.register(fastifyStatic, { root: webFolder })

  return app
}
