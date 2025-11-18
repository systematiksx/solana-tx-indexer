// lower number = more urgent
export const PRIO = { live: 0, backfill: 1 } as const
export type Prio = (typeof PRIO)[keyof typeof PRIO]

type Task = {
  prio: Prio
  run: () => Promise<unknown>
  resolve: (v: any) => void
  reject: (e: unknown) => void
}

export class Sched {
  limit: number
  inFlight = 0
  private queues: Task[][] = [[], []]

  constructor(limit: number) {
    this.limit = limit
  }

  submit<T>(prio: Prio, run: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queues[prio].push({ prio, run, resolve, reject })
      this.pump()
    })
  }

  get pending() {
    return this.queues.reduce((n, q) => n + q.length, 0)
  }

  private next(): Task | undefined {
    for (const q of this.queues) if (q.length) return q.shift()
  }

  private pump() {
    while (this.inFlight < this.limit) {
      const t = this.next()
      if (!t) return
      this.inFlight++
      t.run()
        .then(t.resolve, t.reject)
        .finally(() => {
          this.inFlight--
          this.pump()
        })
    }
  }
}
