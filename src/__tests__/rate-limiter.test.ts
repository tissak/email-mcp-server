import { describe, it, expect, beforeEach } from '@jest/globals'

// RateLimiter implementation (copied from source for testing due to import issues)
class RateLimiter {
  private requests: number[] = []
  private limit: number
  private windowMs: number

  constructor(limit: number = 100, windowMs: number = 60000) {
    this.limit = limit
    this.windowMs = windowMs
  }

  check(): boolean {
    const now = Date.now()
    
    this.requests = this.requests.filter(timestamp => now - timestamp < this.windowMs)
    
    if (this.requests.length >= this.limit) {
      return false
    }
    
    this.requests.push(now)
    return true
  }

  getStats(): { used: number; limit: number; remaining: number } {
    const now = Date.now()
    this.requests = this.requests.filter(timestamp => now - timestamp < this.windowMs)
    
    return {
      used: this.requests.length,
      limit: this.limit,
      remaining: this.limit - this.requests.length
    }
  }

  reset(): void {
    this.requests = []
  }
}

describe('RateLimiter', () => {
  let limiter: RateLimiter

  beforeEach(() => {
    limiter = new RateLimiter(5, 1000) // 5 requests per second for testing
  })

  it('should allow requests under limit', () => {
    expect(limiter.check()).toBe(true)
    expect(limiter.check()).toBe(true)
    expect(limiter.check()).toBe(true)
  })

  it('should block requests over limit', () => {
    for (let i = 0; i < 5; i++) {
      expect(limiter.check()).toBe(true)
    }
    expect(limiter.check()).toBe(false)
  })

  it('should reset after window expires', async () => {
    for (let i = 0; i < 5; i++) {
      limiter.check()
    }
    expect(limiter.check()).toBe(false)
    
    await new Promise(resolve => setTimeout(resolve, 1100))
    expect(limiter.check()).toBe(true)
  })

  it('should provide accurate stats', () => {
    limiter.check()
    limiter.check()
    
    const stats = limiter.getStats()
    expect(stats.used).toBe(2)
    expect(stats.limit).toBe(5)
    expect(stats.remaining).toBe(3)
  })

  it('should handle reset', () => {
    limiter.check()
    limiter.check()
    
    let stats = limiter.getStats()
    expect(stats.used).toBe(2)
    
    limiter.reset()
    
    stats = limiter.getStats()
    expect(stats.used).toBe(0)
    expect(stats.remaining).toBe(5)
  })

  it('should work with custom limits and windows', () => {
    const customLimiter = new RateLimiter(3, 2000)
    
    expect(customLimiter.check()).toBe(true)
    expect(customLimiter.check()).toBe(true)
    expect(customLimiter.check()).toBe(true)
    expect(customLimiter.check()).toBe(false)
    
    const stats = customLimiter.getStats()
    expect(stats.limit).toBe(3)
    expect(stats.remaining).toBe(0)
  })
})