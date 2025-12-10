import { enqueue } from './backfill.ts'
import { config } from './config.ts'
import { db } from './db/client.ts'
import { log } from './log.ts'
import { nudge } from './worker.ts'

export type LogsValue = { signature: string; err: unknown; logs: string[] }

// node 22+ has a global WebSocket, no ws dep needed
export function subscribeLogs(address: string, onSig: (v: LogsValue, slot: number) => void) {
  const ws = new WebSocket(config.wsUrl)
  ws.addEventListener('open', () => {
    ws.send(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'logsSubscribe',
        params: [{ mentions: [address] }, { commitment: 'confirmed' }],
      }),
    )
  })
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data))
    if (msg.id === 1) {
      log.info('subscribed', { address, sub: msg.result })
      return
    }
    if (msg.method === 'logsNotification') {
      const { context, value } = msg.params.result
      onSig(value, context.slot)
    }
  })
  ws.addEventListener('close', (ev) => log.warn('ws closed', { address, code: ev.code }))
  ws.addEventListener('error', () => log.warn('ws error', { address }))
  return ws
}

export function startTail(address: string) {
  return subscribeLogs(address, (v, slot) => {
    log.debug('live sig', { address, sig: v.signature, slot })
    enqueue(db, address, [{ signature: v.signature, slot, blockTime: null, err: v.err }], 'live')
      .then(nudge)
      .catch((e) => log.error('enqueue failed', { err: (e as Error).message }))
  })
}
