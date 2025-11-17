import { config } from './config.ts'
import { log } from './log.ts'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function once(method: string, params: unknown[]) {
  const res = await fetch(config.rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  if (res.status === 429) throw new Error(`${method}: 429`)
  const body = (await res.json()) as any
  if (body.error) throw new Error(`${method}: ${body.error.message}`)
  return body.result
}

export async function rpc(method: string, params: unknown[]) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await once(method, params)
    } catch (e) {
      if (attempt >= 5) throw e
      log.warn('retry', { method, attempt, err: (e as Error).message })
      await sleep(500 * attempt)
    }
  }
}
