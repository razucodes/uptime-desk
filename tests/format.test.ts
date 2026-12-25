import { expect, test } from 'vitest'
import type { Monitor } from '../src/web/api.ts'
import { duration, headline } from '../src/web/format.ts'

const monitor = (over: Partial<Monitor>): Monitor => ({
  id: 1, name: 'Shop', url: 'https://example.com', paused: false, status: 'up',
  uptime_24h: 100, avg_ms_24h: 80, recent: [], ...over,
})

test.each([
  [[], 'Nothing is being watched yet'],
  [[monitor({})], 'All services are up'],
  [[monitor({}), monitor({ status: 'down', name: 'API' })], 'API is down'],
  [[monitor({ status: 'down' }), monitor({ status: 'down' })], '2 services are down'],
  [[monitor({ status: 'unknown' })], 'Waiting for first results'],
  [[monitor({}), monitor({ status: 'down', paused: true })], 'All services are up'],
])('headline %#', (monitors, text) => {
  expect(headline(monitors).text).toBe(text)
})

test('duration covers closed and still-open incidents', () => {
  const start = '2026-01-01T00:00:00Z'
  expect(duration(start, '2026-01-01T00:00:30Z')).toBe('under a minute')
  expect(duration(start, '2026-01-01T02:05:00Z')).toBe('2 h 5 min')
  expect(duration(start, null, Date.parse('2026-01-01T00:04:00Z'))).toBe('4 min')
})
