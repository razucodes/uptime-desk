export type CheckResult = {
  ok: boolean
  statusCode: number | null
  responseMs: number
  error: string | null
}

/** Request a URL once. Any 2xx answer after redirects counts as up. Never throws. */
export async function checkUrl(url: string, timeoutMs = 10_000): Promise<CheckResult> {
  const started = performance.now()
  const elapsed = () => Math.round(performance.now() - started)

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'uptime-desk/0.1' },
    })
    const responseMs = elapsed()
    // Only the status matters, so don't download the page.
    await response.body?.cancel()
    return {
      ok: response.ok,
      statusCode: response.status,
      responseMs,
      error: response.ok ? null : `HTTP ${response.status}`,
    }
  } catch (error) {
    return { ok: false, statusCode: null, responseMs: elapsed(), error: describe(error, timeoutMs) }
  }
}

function describe(error: unknown, timeoutMs: number): string {
  if (!(error instanceof Error)) return 'Request failed'
  if (error.name === 'TimeoutError') return `No answer within ${timeoutMs / 1000}s`
  // fetch() hides the useful reason, such as ECONNREFUSED, in `cause`.
  const cause = error.cause as { code?: string } | undefined
  return cause?.code ?? error.message
}
