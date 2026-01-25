import { config } from './config.ts'
import { parseRetryAfter } from './scheduler/backoff.ts'

export class RpcHttpError extends Error {
  status: number
  retryAfter: string | null
  constructor(method: string, status: number, retryAfter: string | null) {
    super(`${method}: http ${status}`)
    this.status = status
    this.retryAfter = retryAfter
  }
}

export class RpcError extends Error {
  code: number
  data: unknown
  constructor(method: string, err: { code: number; message: string; data?: unknown }) {
    super(`${method}: ${err.message} (${err.code})`)
    this.code = err.code
    this.data = err.data
  }
}

export async function rpc(method: string, params: unknown[]) {
  const res = await fetch(config.rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(config.rpcTimeoutMs),
  })
  if (!res.ok) throw new RpcHttpError(method, res.status, res.headers.get('retry-after'))
  const body = JSON.parse(await res.text(), keepBigInts) as any
  if (body.error) throw new RpcError(method, body.error)
  return body.result
}

// JSON.parse turns 9007199254740993 into ...992. lamport balances of big accounts are
// past 2^53, so hand those back as the original digits (string). node 21+ passes the
// source text to revivers
function keepBigInts(_key: string, value: unknown, ctx?: { source?: string }) {
  if (typeof value === 'number' && !Number.isSafeInteger(value) && ctx?.source && /^-?\d+$/.test(ctx.source))
    return ctx.source
  return value
}

export function retryable(e: unknown) {
  if (e instanceof RpcHttpError) return e.status === 429 || e.status >= 500
  if (e instanceof RpcError) return false
  // fetch failed, socket hang up etc
  return true
}

const isTimeout = (e: unknown) => e instanceof DOMException && e.name === 'TimeoutError'

// timeouts count as congestion too: same as a lost packet in tcp, the endpoint is
// drowning and more parallelism won't help
export function isCongestion(e: unknown) {
  return (e instanceof RpcHttpError && e.status === 429) || isTimeout(e)
}

export function retryAfterMs(e: unknown): number | undefined {
  if (e instanceof RpcHttpError) return parseRetryAfter(e.retryAfter)
  return undefined
}
