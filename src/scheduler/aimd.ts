// tcp-ish congestion window for "how many requests in flight".
// success: +increase/limit, so roughly +increase per full window of successes
// congestion (429): limit *= decrease
export type AimdOpts = {
  initial: number
  min: number
  max: number
  increase?: number
  decrease?: number
}

export class Aimd {
  limit: number
  readonly min: number
  readonly max: number
  readonly increase: number
  readonly decrease: number
  private lastCut = -Infinity

  constructor(o: AimdOpts) {
    this.limit = o.initial
    this.min = o.min
    this.max = o.max
    this.increase = o.increase ?? 1
    this.decrease = o.decrease ?? 0.5
  }

  get window() {
    return Math.max(this.min, Math.floor(this.limit))
  }

  // only grow when we were actually using the window. otherwise a trickle of live requests
  // (1 in flight at a time) slowly ratchets the limit up to max, and the next backfill burst
  // fires max requests at once straight into a 429 wall. (rfc 7661-ish)
  onSuccess(inFlight: number) {
    if (inFlight < this.window) return
    this.limit = Math.min(this.max, this.limit + this.increase / this.limit)
  }

  // a whole window of requests in flight will all come back 429 together. that's one
  // congestion event, not 8, so ignore anything that was sent before the last cut
  onCongestion(startedAt: number, now: number): boolean {
    if (startedAt <= this.lastCut) return false
    this.limit = Math.max(this.min, this.limit * this.decrease)
    this.lastCut = now
    return true
  }
}
