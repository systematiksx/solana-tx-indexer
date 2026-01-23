import { describe, expect, it } from 'vitest'
import { backoffDelay, parseRetryAfter } from '../src/scheduler/backoff.ts'

describe('parseRetryAfter', () => {
  const now = Date.parse('2026-01-23T12:00:00Z')

  it('seconds', () => {
    expect(parseRetryAfter('3', now)).toBe(3000)
    expect(parseRetryAfter(' 0 ', now)).toBe(0)
    expect(parseRetryAfter('1.5', now)).toBe(1500)
  })

  it('http date', () => {
    expect(parseRetryAfter('Fri, 23 Jan 2026 12:00:05 GMT', now)).toBe(5000)
    // in the past -> go now
    expect(parseRetryAfter('Fri, 23 Jan 2026 11:00:00 GMT', now)).toBe(0)
  })

  it('garbage / missing', () => {
    expect(parseRetryAfter(null, now)).toBeUndefined()
    expect(parseRetryAfter('', now)).toBeUndefined()
    expect(parseRetryAfter('soon', now)).toBeUndefined()
  })
})

describe('backoffDelay', () => {
  it('stays inside [0, min(cap, base*2^(n-1))]', () => {
    for (let n = 1; n <= 12; n++) {
      const ceil = Math.min(10_000, 100 * 2 ** (n - 1))
      expect(backoffDelay(n, 100, 10_000, () => 0)).toBe(0)
      expect(backoffDelay(n, 100, 10_000, () => 0.999999)).toBeLessThan(ceil)
      expect(backoffDelay(n, 100, 10_000, () => 0.999999)).toBeGreaterThanOrEqual(ceil - 1)
    }
  })
})
