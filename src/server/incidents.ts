/** One failed check is often a network blip, so wait for a few in a row. */
export const FAILURES_BEFORE_INCIDENT = 3

export type Status = 'unknown' | 'up' | 'down'
export type State = { status: Status; failures: number }
export type Decision = State & { action: 'open' | 'resolve' | 'none' }

/** Decide what one check result means for a monitor. No database, so easy to test. */
export function decide(before: State, ok: boolean): Decision {
  if (ok) {
    return { status: 'up', failures: 0, action: before.status === 'down' ? 'resolve' : 'none' }
  }

  const failures = before.failures + 1
  if (before.status === 'down') return { status: 'down', failures, action: 'none' }
  if (failures >= FAILURES_BEFORE_INCIDENT) return { status: 'down', failures, action: 'open' }
  return { status: before.status, failures, action: 'none' }
}
