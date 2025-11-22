// "full jitter": uniform in [0, min(cap, base * 2^(attempt-1))]
// spreads retries out so N failed requests don't all come back at the same instant
export function backoffDelay(attempt: number, baseMs: number, capMs: number, rand = Math.random) {
  const ceil = Math.min(capMs, baseMs * 2 ** (attempt - 1))
  return Math.floor(rand() * ceil)
}
