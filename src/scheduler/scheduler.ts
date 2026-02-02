import { Aimd, type AimdOpts } from './aimd.ts'
import { backoffDelay } from './backoff.ts'
import { TokenBucket } from './token-bucket.ts'

// lower number = more urgent
export const PRIO = { live: 0, finalize: 1, backfill: 2 } as const
export type Prio = (typeof PRIO)[keyof typeof PRIO]

type Task = {
  prio: Prio
  run: () => Promise<unknown>
  attempt: number
  enqueuedAt: number
  startedAt: number
  resolve: (v: any) => void
  reject: (e: unknown) => void
}

export type EndpointOpts = {
  concurrency: AimdOpts
  rps?: number
}

export type SchedulerOpts = {
  endpoints: Record<string, EndpointOpts>
  maxAttempts?: number
  baseDelayMs?: number
  maxDelayMs?: number
  retryable?: (e: unknown) => boolean
  retryAfterMs?: (e: unknown) => number | undefined
  // 429-ish: the endpoint is telling us to slow down, not just this request
  isCongestion?: (e: unknown) => boolean
  // a task waiting longer than this jumps the priority order, so a steady stream of live
  // work can't starve backfill forever. 0 = strict priorities
  agingMs?: number
}

class Endpoint {
  readonly name: string
  readonly aimd: Aimd
  readonly bucket: TokenBucket | undefined
  inFlight = 0
  pausedUntil = 0
  queues: Task[][] = Object.values(PRIO).map(() => [])
  wake: NodeJS.Timeout | undefined
  wakeAt = Infinity
  counts = { ok: 0, retried: 0, failed: 0, congested: 0 }

  constructor(name: string, o: EndpointOpts) {
    this.name = name
    this.aimd = new Aimd(o.concurrency)
    this.bucket = o.rps ? new TokenBucket(o.rps) : undefined
  }

  get pending() {
    return this.queues.reduce((n, q) => n + q.length, 0)
  }

  next(now: number, agingMs: number): Task | undefined {
    if (agingMs > 0) {
      let oldest: Task[] | undefined
      for (const q of this.queues) {
        const head = q[0]
        if (head && now - head.enqueuedAt > agingMs && (!oldest || head.enqueuedAt < oldest[0]!.enqueuedAt))
          oldest = q
      }
      if (oldest) return oldest.shift()
    }
    for (const q of this.queues) if (q.length) return q.shift()
    return undefined
  }

  queue(p: Prio): Task[] {
    const q = this.queues[p]
    if (!q) throw new Error(`bad prio ${p}`)
    return q
  }
}

export class Scheduler {
  private eps = new Map<string, Endpoint>()
  private opts: Required<Omit<SchedulerOpts, 'endpoints'>>

  constructor(opts: SchedulerOpts) {
    for (const [name, o] of Object.entries(opts.endpoints)) this.eps.set(name, new Endpoint(name, o))
    this.opts = {
      maxAttempts: 5,
      baseDelayMs: 250,
      maxDelayMs: 20_000,
      retryable: () => true,
      retryAfterMs: () => undefined,
      isCongestion: () => false,
      agingMs: 30_000,
      ...opts,
    }
  }

  endpoint(name: string) {
    const ep = this.eps.get(name)
    if (!ep) throw new Error(`unknown endpoint ${name}`)
    return ep
  }

  submit<T>(endpoint: string, prio: Prio, run: () => Promise<T>): Promise<T> {
    const ep = this.endpoint(endpoint)
    return new Promise<T>((resolve, reject) => {
      ep.queue(prio).push({ prio, run, attempt: 1, enqueuedAt: Date.now(), startedAt: 0, resolve, reject })
      this.pump(ep)
    })
  }

  stats() {
    const out: Record<string, unknown> = {}
    for (const ep of this.eps.values()) {
      out[ep.name] = {
        window: ep.aimd.window,
        limit: Number(ep.aimd.limit.toFixed(2)),
        inFlight: ep.inFlight,
        pending: ep.pending,
        pausedMs: Math.max(0, ep.pausedUntil - Date.now()),
        ...ep.counts,
      }
    }
    return out
  }

  get pending() {
    let n = 0
    for (const ep of this.eps.values()) n += ep.pending
    return n
  }

  private armWake(ep: Endpoint, ms: number) {
    const at = Date.now() + ms
    if (ep.wake && ep.wakeAt <= at) return
    clearTimeout(ep.wake)
    ep.wakeAt = at
    ep.wake = setTimeout(() => {
      ep.wake = undefined
      ep.wakeAt = Infinity
      this.pump(ep)
    }, ms)
  }

  private pauseFor(ep: Endpoint, ms: number) {
    const until = Date.now() + ms
    if (until <= ep.pausedUntil) return
    ep.pausedUntil = until
    this.armWake(ep, ms)
  }

  private pump(ep: Endpoint) {
    const now = Date.now()
    if (now < ep.pausedUntil) return this.armWake(ep, ep.pausedUntil - now)
    while (ep.inFlight < ep.aimd.window && ep.pending > 0) {
      if (ep.bucket && !ep.bucket.take(now)) return this.armWake(ep, ep.bucket.waitMs(now))
      this.start(ep, ep.next(now, this.opts.agingMs)!)
    }
  }

  private start(ep: Endpoint, t: Task) {
    ep.inFlight++
    t.startedAt = Date.now()
    t.run().then(
      (v) => {
        ep.aimd.onSuccess(ep.inFlight)
        ep.inFlight--
        ep.counts.ok++
        t.resolve(v)
        this.pump(ep)
      },
      (e) => {
        ep.inFlight--
        this.failed(ep, t, e)
        this.pump(ep)
      },
    )
  }

  private failed(ep: Endpoint, t: Task, e: unknown) {
    if (t.attempt >= this.opts.maxAttempts || !this.opts.retryable(e)) {
      ep.counts.failed++
      return t.reject(e)
    }
    ep.counts.retried++
    const delay = Math.max(
      this.opts.retryAfterMs(e) ?? 0,
      backoffDelay(t.attempt, this.opts.baseDelayMs, this.opts.maxDelayMs),
    )
    t.attempt++
    if (this.opts.isCongestion(e)) {
      ep.counts.congested++
      ep.aimd.onCongestion(t.startedAt, Date.now())
      this.pauseFor(ep, delay)
    }
    setTimeout(() => {
      ep.queue(t.prio).unshift(t)
      this.pump(ep)
    }, delay)
  }
}
