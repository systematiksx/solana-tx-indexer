// requests/sec cap on top of the concurrency window. helius free tier is ~10 rps,
// and a window of 8 with fast responses can easily blow through that
export class TokenBucket {
  readonly rate: number
  readonly burst: number
  private tokens: number
  private last: number

  constructor(rate: number, burst = rate, now = Date.now()) {
    this.rate = rate
    this.burst = burst
    this.tokens = burst
    this.last = now
  }

  private refill(now: number) {
    const dt = (now - this.last) / 1000
    if (dt > 0) {
      this.tokens = Math.min(this.burst, this.tokens + dt * this.rate)
      this.last = now
    }
  }

  take(now = Date.now()): boolean {
    this.refill(now)
    if (this.tokens < 1) return false
    this.tokens -= 1
    return true
  }

  waitMs(now = Date.now()): number {
    this.refill(now)
    return this.tokens >= 1 ? 0 : Math.ceil(((1 - this.tokens) / this.rate) * 1000)
  }
}
