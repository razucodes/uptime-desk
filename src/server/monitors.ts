import { type Db, transaction } from './db.ts'
import { type CheckResult, checkUrl } from './checker.ts'
import { type Status, decide } from './incidents.ts'
import { checkDuration, checksTotal, monitorUp } from './metrics.ts'

export type Monitor = {
  id: number
  name: string
  url: string
  interval_seconds: number
  paused: boolean
  status: Status
  consecutive_failures: number
}

const COLUMNS = 'id, name, url, interval_seconds, paused, status, consecutive_failures'

export async function createMonitor(
  db: Db,
  input: { name: string; url: string; intervalSeconds: number },
): Promise<Monitor | null> {
  const { rows } = await db.query<Monitor>(
    `INSERT INTO monitors (name, url, interval_seconds) VALUES ($1, $2, $3)
     ON CONFLICT (url) DO NOTHING RETURNING ${COLUMNS}`,
    [input.name, input.url, input.intervalSeconds],
  )
  return rows[0] ?? null
}

export async function findMonitor(db: Db, id: number): Promise<Monitor | null> {
  const { rows } = await db.query<Monitor>(`SELECT ${COLUMNS} FROM monitors WHERE id = $1`, [id])
  return rows[0] ?? null
}

export async function setPaused(db: Db, id: number, paused: boolean): Promise<Monitor | null> {
  const { rows } = await db.query<Monitor>(
    `UPDATE monitors SET paused = $2, next_check_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, paused],
  )
  return rows[0] ?? null
}

export async function deleteMonitor(db: Db, id: number): Promise<boolean> {
  const { rows } = await db.query<{ name: string }>('DELETE FROM monitors WHERE id = $1 RETURNING name', [id])
  if (rows[0]) monitorUp.remove(rows[0].name)
  return rows.length > 0
}

/**
 * Take the monitors that are due and move their next check forward in the same
 * statement. SKIP LOCKED lets several servers share the work: each one skips
 * rows another server is claiming, so no site is checked twice.
 */
export async function claimDue(db: Db, limit = 20): Promise<Monitor[]> {
  const { rows } = await db.query<Monitor>(
    `UPDATE monitors SET next_check_at = now() + make_interval(secs => interval_seconds)
     WHERE id IN (
       SELECT id FROM monitors WHERE NOT paused AND next_check_at <= now()
       ORDER BY next_check_at LIMIT $1 FOR UPDATE SKIP LOCKED
     )
     RETURNING ${COLUMNS}`,
    [limit],
  )
  return rows
}

/** Save a result, update the monitor and open or resolve its incident together. */
export async function recordCheck(db: Db, monitorId: number, result: CheckResult): Promise<void> {
  await transaction(db, async (client) => {
    // Lock the row so two results for one monitor are counted one after the other.
    const { rows } = await client.query<Monitor>(
      `SELECT ${COLUMNS} FROM monitors WHERE id = $1 FOR UPDATE`,
      [monitorId],
    )
    const monitor = rows[0]
    if (!monitor) return // deleted while its check was running

    await client.query(
      `INSERT INTO checks (monitor_id, ok, status_code, response_ms, error) VALUES ($1, $2, $3, $4, $5)`,
      [monitorId, result.ok, result.statusCode, result.responseMs, result.error],
    )

    const next = decide({ status: monitor.status, failures: monitor.consecutive_failures }, result.ok)
    await client.query('UPDATE monitors SET status = $2, consecutive_failures = $3 WHERE id = $1', [
      monitorId,
      next.status,
      next.failures,
    ])

    if (next.action === 'open') {
      await client.query('INSERT INTO incidents (monitor_id, cause) VALUES ($1, $2)', [
        monitorId,
        result.error ?? 'Check failed',
      ])
    } else if (next.action === 'resolve') {
      await client.query(
        'UPDATE incidents SET resolved_at = now() WHERE monitor_id = $1 AND resolved_at IS NULL',
        [monitorId],
      )
    }

    checksTotal.inc({ result: result.ok ? 'ok' : 'failed' })
    checkDuration.observe(result.responseMs / 1000)
    if (next.status !== 'unknown') monitorUp.set({ monitor: monitor.name }, next.status === 'up' ? 1 : 0)
  })
}

export async function runCheck(db: Db, monitor: Monitor): Promise<CheckResult> {
  const result = await checkUrl(monitor.url)
  await recordCheck(db, monitor.id, result)
  return result
}

/** Everything the status page shows, in one query. */
export async function statusSummary(db: Db) {
  const { rows } = await db.query<{
    id: number
    name: string
    url: string
    paused: boolean
    status: Status
    uptime_24h: number | null
    avg_ms_24h: number | null
    recent: { at: string; ok: boolean; ms: number; error: string | null }[]
  }>(`
    SELECT m.id, m.name, m.url, m.paused, m.status, day.uptime_24h, day.avg_ms_24h,
           COALESCE(latest.recent, '[]') AS recent
    FROM monitors m
    LEFT JOIN LATERAL (
      SELECT round(100.0 * count(*) FILTER (WHERE ok) / NULLIF(count(*), 0), 2)::float AS uptime_24h,
             (avg(response_ms) FILTER (WHERE ok))::int AS avg_ms_24h
      FROM checks WHERE monitor_id = m.id AND checked_at > now() - interval '24 hours'
    ) day ON true
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object('at', checked_at, 'ok', ok, 'ms', response_ms, 'error', error)
                      ORDER BY checked_at) AS recent
      FROM (SELECT * FROM checks WHERE monitor_id = m.id ORDER BY checked_at DESC LIMIT 40) c
    ) latest ON true
    ORDER BY m.name
  `)
  return rows
}

export async function recentIncidents(db: Db) {
  const { rows } = await db.query<{
    id: number
    monitor: string
    cause: string
    opened_at: Date
    resolved_at: Date | null
  }>(`
    SELECT i.id, m.name AS monitor, i.cause, i.opened_at, i.resolved_at
    FROM incidents i JOIN monitors m ON m.id = i.monitor_id
    ORDER BY i.resolved_at IS NOT NULL, i.opened_at DESC LIMIT 20
  `)
  return rows
}

export async function deleteOldChecks(db: Db, days = 30): Promise<number> {
  const { rowCount } = await db.query(
    'DELETE FROM checks WHERE checked_at < now() - make_interval(days => $1)',
    [days],
  )
  return rowCount ?? 0
}
