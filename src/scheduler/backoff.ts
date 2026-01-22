// "full jitter": uniform in [0, min(cap, base * 2^(attempt-1))]
// spreads retries out so N failed requests don't all come back at the same instant
export function backoffDelay(attempt: number, baseMs: number, capMs: number, rand = Math.random) {
  const ceil = Math.min(capMs, baseMs * 2 ** (attempt - 1))
  return Math.floor(rand() * ceil)
}

// Retry-After is either delta-seconds or an HTTP-date (rfc 9110 10.2.3)
export function parseRetryAfter(v: string | null | undefined, now = Date.now()): number | undefined {
  if (!v) return undefined
  const s = v.trim()
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s) * 1000)
  const at = Date.parse(s)
  if (Number.isNaN(at)) return undefined
  return Math.max(0, at - now)
}
