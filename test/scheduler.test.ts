import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIO, Scheduler } from '../src/scheduler/scheduler.ts'

class Http429 extends Error {}

function deferred<T = void>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const mk = (initial = 2, max = 8) =>
  new Scheduler({
    endpoints: { rpc: { concurrency: { initial, min: 1, max } } },
    maxAttempts: 3,
    baseDelayMs: 100,
    maxDelayMs: 1000,
    isCongestion: (e) => e instanceof Http429,
  })

describe('scheduler', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('never runs more than the window', async () => {
    const s = mk(2, 2)
    const gates = [deferred(), deferred(), deferred(), deferred()]
    let running = 0
    let peak = 0
    const all = gates.map((g) =>
      s.submit('rpc', PRIO.backfill, async () => {
        running++
        peak = Math.max(peak, running)
        await g.promise
        running--
      }),
    )
    expect(running).toBe(2)
    gates.forEach((g) => g.resolve())
    await Promise.all(all)
    expect(peak).toBe(2)
  })

  it('live jumps ahead of queued backfill', async () => {
    const s = mk(1, 1)
    const order: string[] = []
    const gate = deferred()
    const first = s.submit('rpc', PRIO.backfill, () => gate.promise)
    const b = s.submit('rpc', PRIO.backfill, async () => order.push('backfill'))
    const l = s.submit('rpc', PRIO.live, async () => order.push('live'))
    gate.resolve()
    await Promise.all([first, b, l])
    expect(order).toEqual(['live', 'backfill'])
  })

  it('retries then succeeds', async () => {
    const s = mk()
    let calls = 0
    const p = s.submit('rpc', PRIO.backfill, async () => {
      if (++calls < 3) throw new Error('flaky')
      return 'ok'
    })
    await vi.advanceTimersByTimeAsync(5000)
    await expect(p).resolves.toBe('ok')
    expect(calls).toBe(3)
  })

  it('gives up after maxAttempts', async () => {
    const s = mk()
    let calls = 0
    const p = s.submit('rpc', PRIO.backfill, async () => {
      calls++
      throw new Error('nope')
    })
    p.catch(() => {})
    await vi.advanceTimersByTimeAsync(5000)
    await expect(p).rejects.toThrow('nope')
    expect(calls).toBe(3)
  })

  it('grows the window on success, cuts it on 429', async () => {
    const s = mk(4, 16)
    // has to be concurrent, sequential submits are app-limited and don't grow it
    await Promise.all(Array.from({ length: 40 }, (_, i) => s.submit('rpc', PRIO.backfill, async () => i)))
    expect(s.endpoint('rpc').aimd.limit).toBeGreaterThan(6)
    const before = s.endpoint('rpc').aimd.limit
    let first = true
    const p = s.submit('rpc', PRIO.backfill, async () => {
      if (first) {
        first = false
        throw new Http429()
      }
    })
    await vi.advanceTimersByTimeAsync(5000)
    await p
    expect(s.endpoint('rpc').aimd.limit).toBeLessThan(before)
  })

  it('a burst of 429s only cuts the window once', async () => {
    const s = mk(8, 8)
    const tries = new Map<number, number>()
    const all = Array.from({ length: 8 }, (_, i) =>
      s.submit('rpc', PRIO.backfill, async () => {
        const n = (tries.get(i) ?? 0) + 1
        tries.set(i, n)
        await Promise.resolve()
        if (n === 1) throw new Http429()
      }),
    )
    await vi.advanceTimersByTimeAsync(10)
    expect(s.endpoint('rpc').aimd.limit).toBe(4)
    await vi.advanceTimersByTimeAsync(5000)
    await Promise.all(all)
  })

  it('respects rps', async () => {
    const s = new Scheduler({ endpoints: { rpc: { concurrency: { initial: 8, min: 1, max: 8 }, rps: 2 } } })
    const t0 = Date.now()
    const times: number[] = []
    const all = Array.from({ length: 6 }, () => s.submit('rpc', PRIO.backfill, async () => times.push(Date.now() - t0)))
    await vi.advanceTimersByTimeAsync(3000)
    await Promise.all(all)
    // burst of 2, then one every 500ms
    expect(times).toEqual([0, 0, 500, 1000, 1500, 2000])
  })

  it('a paused endpoint does not block the others', async () => {
    const s = new Scheduler({
      endpoints: {
        a: { concurrency: { initial: 1, min: 1, max: 1 } },
        b: { concurrency: { initial: 1, min: 1, max: 1 } },
      },
      isCongestion: (e) => e instanceof Http429,
      retryAfterMs: () => 10_000,
    })
    let aCalls = 0
    const a = s.submit('a', PRIO.backfill, async () => {
      if (++aCalls === 1) throw new Http429()
      return 'a'
    })
    await vi.advanceTimersByTimeAsync(1)
    const b = await s.submit('b', PRIO.backfill, async () => 'b')
    expect(b).toBe('b')
    expect(aCalls).toBe(1)
    await vi.advanceTimersByTimeAsync(10_000)
    await expect(a).resolves.toBe('a')
  })

  it('an old backfill task overtakes fresh live ones', async () => {
    const s = new Scheduler({
      endpoints: { rpc: { concurrency: { initial: 1, min: 1, max: 1 } } },
      agingMs: 1000,
    })
    const order: string[] = []
    const gate = deferred()
    const blocker = s.submit('rpc', PRIO.live, () => gate.promise)
    const old = s.submit('rpc', PRIO.backfill, async () => order.push('backfill'))
    await vi.advanceTimersByTimeAsync(1500)
    const fresh = s.submit('rpc', PRIO.live, async () => order.push('live'))
    gate.resolve()
    await Promise.all([blocker, old, fresh])
    expect(order).toEqual(['backfill', 'live'])
  })

  it('does not grow the window when only 1 request is ever in flight', async () => {
    const s = mk(2, 16)
    for (let i = 0; i < 50; i++) await s.submit('rpc', PRIO.live, async () => i)
    expect(s.endpoint('rpc').aimd.limit).toBe(2)
  })
})
