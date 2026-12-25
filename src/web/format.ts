import type { Monitor } from './api.ts'

/** The one-line answer at the top of the page. */
export function headline(monitors: Monitor[]): { tone: 'up' | 'down' | 'unknown'; text: string } {
  const active = monitors.filter((monitor) => !monitor.paused)
  const down = active.filter((monitor) => monitor.status === 'down')
  if (active.length === 0) return { tone: 'unknown', text: 'Nothing is being watched yet' }
  if (down.length === 1) return { tone: 'down', text: `${down[0]!.name} is down` }
  if (down.length > 1) return { tone: 'down', text: `${down.length} services are down` }
  if (active.some((monitor) => monitor.status === 'unknown')) {
    return { tone: 'unknown', text: 'Waiting for first results' }
  }
  return { tone: 'up', text: 'All services are up' }
}

/** Length of an incident, such as "4 min" or "2 h 5 min". */
export function duration(from: string, to: string | null, now = Date.now()): string {
  const end = to ? Date.parse(to) : now
  const minutes = Math.floor((end - Date.parse(from)) / 60_000)
  if (minutes < 1) return 'under a minute'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}
