import { isCongestion, retryable, retryAfterMs, rpc } from './rpc.ts'
import { type Prio, Scheduler } from './scheduler/scheduler.ts'

export const sched = new Scheduler({
  endpoints: { rpc: { concurrency: { initial: 2, min: 1, max: 8 }, rps: 5 } },
  retryable,
  retryAfterMs,
  isCongestion,
})

export function call<T = any>(prio: Prio, method: string, params: unknown[]): Promise<T> {
  return sched.submit('rpc', prio, () => rpc(method, params))
}
