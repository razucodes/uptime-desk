export type Check = { at: string; ok: boolean; ms: number; error: string | null }

export type Monitor = {
  id: number
  name: string
  url: string
  paused: boolean
  status: 'unknown' | 'up' | 'down'
  uptime_24h: number | null
  avg_ms_24h: number | null
  recent: Check[]
}

export type Incident = {
  id: number
  monitor: string
  cause: string
  opened_at: string
  resolved_at: string | null
}

export type Status = { monitors: Monitor[]; incidents: Incident[] }

export async function fetchStatus(signal?: AbortSignal): Promise<Status> {
  const response = await fetch('/api/status', { signal })
  if (!response.ok) throw new Error(`Status request failed (${response.status})`)
  return response.json()
}

/** Call an admin route and turn an error answer into a readable message. */
export async function adminRequest(token: string, method: string, path: string, body?: object): Promise<void> {
  const response = await fetch(path, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  })
  if (response.ok) return
  const answer = await response.json().catch(() => null)
  throw new Error(answer?.error ?? `Request failed (${response.status})`)
}
