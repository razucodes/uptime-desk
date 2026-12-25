import { buildApp } from './app.ts'
import { loadConfig } from './config.ts'
import { connect, migrate } from './db.ts'
import { seedDemo } from './demo.ts'
import { startScheduler } from './scheduler.ts'

const config = loadConfig()
const db = connect(config.DATABASE_URL)
await migrate(db)
// Hosts with no shell (such as Render's free tier) add the example monitors at startup instead.
if (process.env.SEED_DEMO === 'true') await seedDemo(db)

const app = buildApp(db, { adminToken: config.ADMIN_TOKEN, logger: true })
await app.listen({ port: config.PORT, host: '0.0.0.0' })
const stopScheduler = config.SCHEDULER === 'on' ? startScheduler(db, app.log) : async () => {}

// Docker sends SIGTERM on stop: finish the work in progress, then exit.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => {
    app.log.info(`${signal} received, shutting down`)
    await stopScheduler()
    await app.close()
    await db.end()
  })
}
