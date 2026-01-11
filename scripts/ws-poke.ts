// print raw logsNotifications for an address for N seconds. node scripts/ws-poke.ts <addr> [secs]
import { config } from '../src/config.ts'

const [addr, secs = '20'] = process.argv.slice(2)
if (!addr) throw new Error('need an address')

const ws = new WebSocket(config.wsUrl)
ws.onopen = () =>
  ws.send(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'logsSubscribe',
      params: [{ mentions: [addr] }, { commitment: 'confirmed' }],
    }),
  )
ws.onmessage = (ev) => {
  const m = JSON.parse(String(ev.data))
  if (m.params?.result) {
    const { context, value } = m.params.result
    console.log(context.slot, value.signature, value.err ? 'ERR' : '', `${value.logs.length} log lines`)
    // console.log(value.logs.join('\n'))
  } else console.log(m)
}
ws.onclose = (ev) => console.log('closed', ev.code, ev.reason)
setTimeout(() => ws.close(), Number(secs) * 1000)
