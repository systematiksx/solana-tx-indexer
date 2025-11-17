import { config } from './config.ts'
import { log } from './log.ts'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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

async function once(method: string, params: unknown[]) {
  const res = await fetch(config.rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (!res.ok) throw new RpcHttpError(method, res.status, res.headers.get('retry-after'))
  const body = (await res.json()) as any
  if (body.error) throw new RpcError(method, body.error)
  return body.result
}

function retryable(e: unknown) {
  if (e instanceof RpcHttpError) return e.status === 429 || e.status >= 500
  if (e instanceof RpcError) return false
  // fetch failed, socket hang up etc
  return true
}

export async function rpc(method: string, params: unknown[]) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await once(method, params)
    } catch (e) {
      if (attempt >= 5 || !retryable(e)) throw e
      log.warn('retry', { method, attempt, err: (e as Error).message })
      await sleep(500 * attempt)
    }
  }
}
