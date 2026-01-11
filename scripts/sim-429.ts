// fake rpc that 429s once more than CAP requests are in flight, to watch the aimd window
// saw-tooth without burning real credits. node scripts/sim-429.ts [cap] [tasks]
import { createServer } from 'node:http'
import { Scheduler, PRIO } from '../src/scheduler/scheduler.ts'

const CAP = Number(process.argv[2] ?? 5)
const TASKS = Number(process.argv[3] ?? 300)

let inflight = 0
let served = 0
let limited = 0
const server = createServer((_req, res) => {
  inflight++
  if (inflight > CAP) {
    inflight--
    limited++
    // res.writeHead(429, { 'retry-after': '1' })
    res.writeHead(429)
    res.end()
    return
  }
  setTimeout(() => {
    inflight--
    served++
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end('{"jsonrpc":"2.0","id":1,"result":null}')
  }, 50 + Math.random() * 100)
})
await new Promise<void>((r) => server.listen(0, r))
const port = (server.address() as { port: number }).port

class Http429 extends Error {}
const sched = new Scheduler({
  endpoints: { fake: { concurrency: { initial: 2, min: 1, max: 32 } } },
  maxAttempts: 20,
  baseDelayMs: 50,
  maxDelayMs: 2000,
  isCongestion: (e) => e instanceof Http429,
})

const t0 = Date.now()
const samples: string[] = []
const iv = setInterval(() => {
  const s = sched.stats().fake as { limit: number; inFlight: number }
  samples.push(`${((Date.now() - t0) / 1000).toFixed(1)}s limit=${s.limit} inflight=${s.inFlight}`)
}, 250)

await Promise.all(
  Array.from({ length: TASKS }, () =>
    sched.submit('fake', PRIO.backfill, async () => {
      const r = await fetch(`http://127.0.0.1:${port}`, { method: 'POST', body: '{}' })
      if (r.status === 429) throw new Http429()
      return r.json()
    }),
  ),
)
clearInterval(iv)
server.close()
console.log(samples.join('\n'))
console.log({ served, limited, secs: (Date.now() - t0) / 1000, cap: CAP })
