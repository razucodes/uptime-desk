import type { Db } from './db.ts'
import { claimDue, deleteOldChecks, runCheck } from './monitors.ts'

const TICK_MS = 1_000
const CLEANUP_MS = 60 * 60 * 1_000

type Log = { error: (details: object, message: string) => void }

/** Every second, check the monitors that are due. Returns a function that stops it. */
export function startScheduler(db: Db, log: Log): () => Promise<void> {
  let stopped = false
  let timer: NodeJS.Timeout | undefined
  let current: Promise<void> = Promise.resolve()
  let lastCleanup = 0

  async function tick() {
    try {
      const due = await claimDue(db)
      // allSettled: one monitor's error must not stop the others.
      const results = await Promise.allSettled(due.map((monitor) => runCheck(db, monitor)))
      for (const result of results) {
        if (result.status === 'rejected') log.error({ err: result.reason }, 'check could not be saved')
      }
      if (Date.now() - lastCleanup > CLEANUP_MS) {
        lastCleanup = Date.now()
        await deleteOldChecks(db)
      }
    } catch (error) {
      log.error({ err: error }, 'scheduler tick failed')
    }
    // Wait for this round before starting the next, so rounds never pile up.
    if (!stopped) schedule()
  }

  function schedule() {
    timer = setTimeout(() => {
      current = tick()
    }, TICK_MS)
  }

  schedule()
  return async () => {
    stopped = true
    clearTimeout(timer)
    await current
  }
}
