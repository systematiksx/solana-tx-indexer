import { config } from './config.ts'
import { isCongestion, retryable, retryAfterMs, rpc } from './rpc.ts'
import { type Prio, Scheduler } from './scheduler/scheduler.ts'

export const sched = new Scheduler({
  endpoints: {
    rpc: {
      concurrency: { initial: config.initialConcurrency, min: 1, max: config.maxConcurrency },
      rps: config.maxRps,
    },
  },
  retryable,
  retryAfterMs,
  isCongestion,
})

export function call<T = any>(prio: Prio, method: string, params: unknown[]): Promise<T> {
  return sched.submit('rpc', prio, () => rpc(method, params))
}
