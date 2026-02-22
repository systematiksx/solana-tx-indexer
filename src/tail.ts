import { catchUp, enqueue } from './backfill.ts'
import { config } from './config.ts'
import { db } from './db/client.ts'
import { log } from './log.ts'
import { backoffDelay } from './scheduler/backoff.ts'
import { nudge } from './worker.ts'

export type LogsValue = { signature: string; err: unknown; logs: string[] }

type Hooks = {
  onSig: (v: LogsValue, slot: number) => void
  onSubscribed?: () => void
  onClose?: () => void
  onFatal?: () => void
}

// node 22+ has a global WebSocket, no ws dep needed
export function subscribeLogs(address: string, hooks: Hooks) {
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
    if (msg.id === 1 && msg.error) {
      // bad address etc. reconnecting won't fix it
      log.error('subscribe failed', { address, err: msg.error.message })
      hooks.onFatal?.()
      ws.close()
      return
    }
    if (msg.id === 1) {
      log.info('subscribed', { address, sub: msg.result })
      hooks.onSubscribed?.()
      return
    }
    if (msg.method === 'logsNotification') {
      const { context, value } = msg.params.result
      hooks.onSig(value, context.slot)
    }
  })
  ws.addEventListener('close', (ev) => {
    log.warn('ws closed', { address, code: ev.code })
    hooks.onClose?.()
  })
  ws.addEventListener('error', () => log.warn('ws error', { address }))
  return ws
}

export function startTail(address: string) {
  let attempt = 0
  let closed = false
  let ws: WebSocket | undefined

  const onSig = (v: LogsValue, slot: number) => {
    log.debug('live sig', { address, sig: v.signature, slot })
    const sig = { signature: v.signature, slot, blockTime: null, err: v.err }
    enqueue(db, address, [sig], 'live', 'confirmed')
      .then(nudge)
      .catch((e) => log.error('enqueue failed', { err: (e as Error).message }))
  }

  const connect = () => {
    ws = subscribeLogs(address, {
      onSig,
      onSubscribed: () => {
        attempt = 0
        // subscription is live now, so anything older than this moment that we missed
        // (first start, or the socket was down) is covered by walking back to newest_sig
        catchUp(address).catch((e) => log.error('catch up failed', { address, err: (e as Error).message }))
      },
      onFatal: () => {
        closed = true
      },
      onClose: () => {
        if (closed) return
        // helius drops idle sockets after a while, and there's no ping() on the
        // browser-style WebSocket. so just reconnect
        const delay = 500 + backoffDelay(++attempt, 1000, 30_000)
        log.info('reconnecting', { address, attempt, delay })
        setTimeout(connect, delay)
      },
    })
  }
  connect()

  return {
    close() {
      closed = true
      ws?.close()
    },
  }
}
