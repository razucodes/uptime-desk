import type { Db } from './db.ts'
import { createMonitor } from './monitors.ts'

/** Adds the example monitors. Safe to run again: ones already there are left alone. */
export async function seedDemo(db: Db, log: (message: string) => void = console.log) {
  for (const [name, target] of [
    ['SEQ Beach Check', 'https://razucodes.github.io/seq-beach-check/'],
    ['Razu Codes tutorials', 'https://razucodes.com/'],
  ] as const) {
    const created = await createMonitor(db, { name, url: target, intervalSeconds: 60 })
    log(created ? `Added ${name}` : `${name} is already there`)
  }
}
