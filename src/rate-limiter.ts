/**
 * Simple token bucket rate limiter
 * Limits number of operations within a time window
 */
export class RateLimiter {
  private requests: number[] = []
  private limit: number
  private windowMs: number

  /**
   * @param limit - Maximum number of requests allowed
   * @param windowMs - Time window in milliseconds (default: 60000 = 1 minute)
   */
  constructor(limit: number = 100, windowMs: number = 60000) {
    this.limit = limit
    this.windowMs = windowMs
  }

  /**
   * Check if a request is allowed under rate limit
   * @returns true if request is allowed, false if rate limited
   */
  check(): boolean {
    const now = Date.now()
    
    // Remove timestamps outside the current window
    this.requests = this.requests.filter(timestamp => now - timestamp < this.windowMs)
    
    // Check if we're at the limit
    if (this.requests.length >= this.limit) {
      return false
    }
    
    // Record this request
    this.requests.push(now)
    return true
  }

  /**
   * Get current usage stats
   */
  getStats(): { used: number; limit: number; remaining: number } {
    const now = Date.now()
    this.requests = this.requests.filter(timestamp => now - timestamp < this.windowMs)
    
    return {
      used: this.requests.length,
      limit: this.limit,
      remaining: this.limit - this.requests.length
    }
  }

  /**
   * Reset the rate limiter
   */
  reset(): void {
    this.requests = []
  }
}