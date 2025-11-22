import { describe, expect, it } from 'vitest'
import { TokenBucket } from '../src/scheduler/token-bucket.ts'

describe('token bucket', () => {
  it('allows a burst then refills at rate', () => {
    const b = new TokenBucket(5, 5, 0)
    for (let i = 0; i < 5; i++) expect(b.take(0)).toBe(true)
    expect(b.take(0)).toBe(false)
    expect(b.waitMs(0)).toBe(200)
    expect(b.take(199)).toBe(false)
    expect(b.take(200)).toBe(true)
  })

  it('does not bank more than burst', () => {
    const b = new TokenBucket(2, 2, 0)
    expect(b.take(60_000)).toBe(true)
    expect(b.take(60_000)).toBe(true)
    expect(b.take(60_000)).toBe(false)
  })
})
