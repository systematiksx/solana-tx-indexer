import { Aimd, type AimdOpts } from './aimd.ts'
import { backoffDelay } from './backoff.ts'
import { TokenBucket } from './token-bucket.ts'

// lower number = more urgent
export const PRIO = { live: 0, backfill: 1 } as const
export type Prio = (typeof PRIO)[keyof typeof PRIO]

type Task = {
  prio: Prio
  run: () => Promise<unknown>
  attempt: number
  startedAt: number
  resolve: (v: any) => void
  reject: (e: unknown) => void
}

export type SchedulerOpts = {
  concurrency: AimdOpts
  rps?: number
  maxAttempts?: number
  baseDelayMs?: number
  maxDelayMs?: number
  retryable?: (e: unknown) => boolean
  retryAfterMs?: (e: unknown) => number | undefined
  // 429-ish: the endpoint is telling us to slow down, not just this request
  isCongestion?: (e: unknown) => boolean
}

export class Scheduler {
  aimd: Aimd
  inFlight = 0
  private queues: Task[][] = [[], []]
  private pausedUntil = 0
  private wake: NodeJS.Timeout | undefined
  private wakeAt = Infinity
  private bucket: TokenBucket | undefined
  private opts: Required<Omit<SchedulerOpts, 'rps'>>

  constructor(opts: SchedulerOpts) {
    this.aimd = new Aimd(opts.concurrency)
    if (opts.rps) this.bucket = new TokenBucket(opts.rps)
    this.opts = {
      maxAttempts: 5,
      baseDelayMs: 250,
      maxDelayMs: 20_000,
      retryable: () => true,
      retryAfterMs: () => undefined,
      isCongestion: () => false,
      ...opts,
    }
  }

  submit<T>(prio: Prio, run: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queues[prio].push({ prio, run, attempt: 1, startedAt: 0, resolve, reject })
      this.pump()
    })
  }

  get pending() {
    return this.queues.reduce((n, q) => n + q.length, 0)
  }

  private next(): Task | undefined {
    for (const q of this.queues) if (q.length) return q.shift()
  }

  private armWake(ms: number) {
    const at = Date.now() + ms
    if (this.wake && this.wakeAt <= at) return
    clearTimeout(this.wake)
    this.wakeAt = at
    this.wake = setTimeout(() => {
      this.wake = undefined
      this.wakeAt = Infinity
      this.pump()
    }, ms)
  }

  private pauseFor(ms: number) {
    const until = Date.now() + ms
    if (until <= this.pausedUntil) return
    this.pausedUntil = until
    this.armWake(ms)
  }

  private pump() {
    const now = Date.now()
    if (now < this.pausedUntil) return this.armWake(this.pausedUntil - now)
    while (this.inFlight < this.aimd.window && this.pending > 0) {
      if (this.bucket && !this.bucket.take(now)) return this.armWake(this.bucket.waitMs(now))
      const t = this.next()!
      this.inFlight++
      t.startedAt = Date.now()
      t.run().then(
        (v) => {
          this.inFlight--
          this.aimd.onSuccess()
          t.resolve(v)
          this.pump()
        },
        (e) => {
          this.inFlight--
          if (t.attempt < this.opts.maxAttempts && this.opts.retryable(e)) {
            const delay = Math.max(
              this.opts.retryAfterMs(e) ?? 0,
              backoffDelay(t.attempt, this.opts.baseDelayMs, this.opts.maxDelayMs),
            )
            t.attempt++
            if (this.opts.isCongestion(e)) {
              this.aimd.onCongestion(t.startedAt, Date.now())
              this.pauseFor(delay)
            }
            setTimeout(() => {
              this.queues[t.prio].unshift(t)
              this.pump()
            }, delay)
          } else {
            t.reject(e)
          }
          this.pump()
        },
      )
    }
  }
}
