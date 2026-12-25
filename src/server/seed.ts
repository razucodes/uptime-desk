import { connect, migrate } from './db.ts'
import { seedDemo } from './demo.ts'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is required')
const db = connect(url)
await migrate(db)
await seedDemo(db)
await db.end()
