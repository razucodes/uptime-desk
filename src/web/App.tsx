import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminPanel } from './AdminPanel.tsx'
import { type Incident, type Monitor, type Status, fetchStatus } from './api.ts'
import { duration, headline } from './format.ts'

const REFRESH_MS = 10_000
const HISTORY = 40

export function App() {
  const [status, setStatus] = useState<Status | null>(null)
  const [stale, setStale] = useState(false)
  // Refreshes can overlap (the timer and a button). Only the newest one may update the page,
  // so a slow, older answer never replaces newer data.
  const latest = useRef(0)

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const request = ++latest.current
    try {
      const next = await fetchStatus(signal)
      if (request !== latest.current) return
      setStatus(next)
      setStale(false)
    } catch {
      // Keep showing the last good data, and say that it may be old.
      if (!signal?.aborted && request === latest.current) setStale(true)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    const timer = setInterval(() => void refresh(controller.signal), REFRESH_MS)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [refresh])

  const summary = status ? headline(status.monitors) : null

  return (
    <div className="page">
      <header>
        <p className="brand">Uptime Desk</p>
        <h1 className={summary?.tone ?? 'unknown'} aria-live="polite">
          {summary?.text ?? (stale ? 'Status is unavailable' : 'Loading status…')}
        </h1>
        {stale && <p role="alert">Can’t reach the server. Trying again every 10 seconds.</p>}
      </header>

      <main>
        <section aria-labelledby="services">
          <h2 id="services">Services</h2>
          <ul className="monitors">
            {status?.monitors.map((monitor) => <MonitorRow key={monitor.id} monitor={monitor} />)}
          </ul>
        </section>

        <section aria-labelledby="incidents">
          <h2 id="incidents">Incidents</h2>
          {status?.incidents.length === 0 && <p className="muted">No incidents recorded.</p>}
          <ul className="incidents">
            {status?.incidents.map((incident) => <IncidentRow key={incident.id} incident={incident} />)}
          </ul>
        </section>

        <AdminPanel monitors={status?.monitors ?? []} onChange={refresh} />
      </main>
    </div>
  )
}

function MonitorRow({ monitor }: { monitor: Monitor }) {
  const state = monitor.paused ? 'paused' : monitor.status
  const label = { up: 'Up', down: 'Down', unknown: 'Pending', paused: 'Paused' }[state]
  const failed = monitor.recent.filter((check) => !check.ok).length
  const slowest = Math.max(1, ...monitor.recent.map((check) => check.ms))

  return (
    <li className="monitor">
      <div className="monitor-name">
        <h3>{monitor.name}</h3>
        <a href={monitor.url}>{new URL(monitor.url).host}</a>
      </div>
      <span className={`state ${state}`}>{label}</span>
      <div
        className="history"
        role="img"
        aria-label={`Last ${monitor.recent.length} checks, ${failed} failed`}
      >
        {Array.from({ length: HISTORY - monitor.recent.length }, (_, index) => (
          <i key={`empty-${index}`} className="empty" />
        ))}
        {monitor.recent.map((check) => (
          <i
            key={check.at}
            className={check.ok ? 'ok' : 'failed'}
            style={{ height: check.ok ? `${25 + (75 * check.ms) / slowest}%` : '100%' }}
            title={`${new Date(check.at).toLocaleString('en-AU')}: ${check.error ?? `${check.ms} ms`}`}
          />
        ))}
      </div>
      <dl>
        <div>
          <dt>Uptime, 24 h</dt>
          <dd>{monitor.uptime_24h === null ? '–' : `${monitor.uptime_24h}%`}</dd>
        </div>
        <div>
          <dt>Average response</dt>
          <dd>{monitor.avg_ms_24h === null ? '–' : `${monitor.avg_ms_24h} ms`}</dd>
        </div>
      </dl>
    </li>
  )
}

function IncidentRow({ incident }: { incident: Incident }) {
  const open = incident.resolved_at === null
  const length = duration(incident.opened_at, incident.resolved_at)
  return (
    <li>
      <strong>{incident.monitor}</strong>
      <span>{incident.cause}</span>
      <time dateTime={incident.opened_at}>
        {new Date(incident.opened_at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}
      </time>
      <span className={`state ${open ? 'down' : 'up'}`}>{open ? `Open, ${length}` : `Resolved, ${length}`}</span>
    </li>
  )
}
