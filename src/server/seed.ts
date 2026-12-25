import { connect, migrate } from './db.ts'
import { createMonitor } from './monitors.ts'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is required')
const db = connect(url)
await migrate(db)

for (const [name, target] of [
  ['SEQ Beach Check', 'https://razucodes.github.io/seq-beach-check/'],
  ['Open-Meteo weather API', 'https://api.open-meteo.com/v1/forecast?latitude=-27.47&longitude=153.03&current=temperature_2m'],
] as const) {
  const created = await createMonitor(db, { name, url: target, intervalSeconds: 60 })
  console.log(created ? `Added ${name}` : `${name} is already there`)
}
await db.end()
