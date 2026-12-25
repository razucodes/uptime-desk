import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'

export type Db = pg.Pool

export function connect(url: string): Db {
  const pool = new pg.Pool({ connectionString: url, max: 10 })
  // An idle connection can drop (a database restart). Without a listener
  // that error would crash the process; the pool reconnects by itself.
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message))
  return pool
}

/** Run `work` in one transaction: everything in it is saved, or nothing is. */
export async function transaction<T>(db: Db, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

/** Apply each .sql file in migrations/ once, in name order. */
export async function migrate(db: Db): Promise<void> {
  const folder = new URL('./migrations/', import.meta.url)
  const files = (await readdir(folder)).filter((file) => file.endsWith('.sql')).sort()

  await transaction(db, async (client) => {
    // Two servers starting together must not run the same migration twice.
    await client.query('SELECT pg_advisory_xact_lock(4210)')
    await client.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)')
    const { rows } = await client.query<{ name: string }>('SELECT name FROM migrations')
    const applied = new Set(rows.map((row) => row.name))

    for (const file of files) {
      if (applied.has(file)) continue
      await client.query(await readFile(new URL(file, folder), 'utf8'))
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [file])
    }
  })
}
