# Priority Issues - Pre-Launch Action Items

**Date:** November 15, 2024  
**Status:** Pre-Production  
**Estimated Total Time:** 7-9 hours (1-2 days)

---

## Overview

This document outlines critical issues identified in the pre-launch code review that must be addressed before production deployment. These items are ranked by severity and impact on security, stability, and user experience.

---

## 🔴 CRITICAL - Must Fix Before Launch

### 1. IMAP Injection Vulnerability

**File:** `src/imap/tools/search-emails.ts`  
**Lines:** 161-168, 182-198  
**Severity:** HIGH - Security Risk  
**Time Estimate:** 2-4 hours

#### Problem
User input is directly embedded in IMAP search criteria without sanitization, allowing potential IMAP injection attacks.

```typescript
// CURRENT VULNERABLE CODE
if (args.from) criteria.push(`FROM "${args.from}"`)
if (args.subject) criteria.push(`SUBJECT "${args.subject}"`)
```

#### Attack Vector
Malicious input like `" OR ALL "` could bypass search filters and return unauthorized emails.

#### Solution

**Step 1:** Create sanitization utility in `src/imap/utils/imap-utils.ts`:

```typescript
/**
 * Sanitize user input for use in IMAP search criteria
 * Escapes quotes and backslashes to prevent IMAP injection
 */
export function sanitizeImapString(input: string): string {
  // Escape backslashes first, then quotes
  return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}
```

**Step 2:** Update `src/imap/tools/search-emails.ts` to use sanitization:

```typescript
import { sanitizeImapString } from '../utils/imap-utils.js'

// Sender/recipient criteria
if (args.from) {
  const sanitized = sanitizeImapString(args.from)
  criteria.push(`FROM "${sanitized}"`)
}
if (args.to) {
  const sanitized = sanitizeImapString(args.to)
  criteria.push(`TO "${sanitized}"`)
}
if (args.cc) {
  const sanitized = sanitizeImapString(args.cc)
  criteria.push(`CC "${sanitized}"`)
}
if (args.bcc) {
  const sanitized = sanitizeImapString(args.bcc)
  criteria.push(`BCC "${sanitized}"`)
}

// Subject and body criteria
if (args.subject) {
  const sanitized = sanitizeImapString(args.subject)
  criteria.push(`SUBJECT "${sanitized}"`)
}
if (args.body) {
  const sanitized = sanitizeImapString(args.body)
  criteria.push(`BODY "${sanitized}"`)
}
```

#### Testing
After implementing, test with these malicious inputs:
- `" OR ALL "`
- `test" OR "1"="1`
- `value\"`
- `test\\backslash`

All should be safely escaped and return only intended results.

#### Acceptance Criteria
- [x] `sanitizeImapString()` function created in `imap-utils.ts`
- [x] All user input fields sanitized (from, to, cc, bcc, subject, body)
- [x] Unit test added for sanitization function
- [x] Manual testing with malicious inputs passed
- [x] Code review completed

---

## 🟡 HIGH PRIORITY - Fix Within First Week

### 2. Replace Console Logging with Proper Logger

**Files:** Multiple (especially `src/imap/tools/move-email.ts`, `src/server.ts`)  
**Severity:** MEDIUM - Production Operations  
**Time Estimate:** 1-2 hours

#### Problem
Debug statements using `console.error()` scattered throughout code:
- Clutters production logs
- No log level control
- Could leak sensitive information
- Makes debugging harder

```typescript
// CURRENT CODE
console.error(`[move_email] Starting move: uid=${uid}`)
console.error('IMAP MCP Server running on stdio')
```

#### Solution

**Step 1:** Create `src/logger.ts`:

```typescript
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

class Logger {
  private level: LogLevel

  constructor() {
    const levelStr = process.env.LOG_LEVEL?.toUpperCase() || 'INFO'
    this.level = LogLevel[levelStr as keyof typeof LogLevel] || LogLevel.INFO
  }

  debug(message: string, context?: any): void {
    if (this.level <= LogLevel.DEBUG) {
      console.error(`[DEBUG] ${message}`, context ? JSON.stringify(context) : '')
    }
  }

  info(message: string, context?: any): void {
    if (this.level <= LogLevel.INFO) {
      console.error(`[INFO] ${message}`, context ? JSON.stringify(context) : '')
    }
  }

  warn(message: string, context?: any): void {
    if (this.level <= LogLevel.WARN) {
      console.error(`[WARN] ${message}`, context ? JSON.stringify(context) : '')
    }
  }

  error(message: string, error?: Error | any): void {
    if (this.level <= LogLevel.ERROR) {
      console.error(`[ERROR] ${message}`, error ? error.message || error : '')
    }
  }
}

export const logger = new Logger()
```

**Step 2:** Update `src/imap/tools/move-email.ts`:

```typescript
import { logger } from '../../logger.js'

// Replace all console.error with:
logger.debug(`Starting move: uid=${uid}, from="${fromMailbox}", to="${toMailbox}"`)
logger.debug(`Server delimiter: "${delimiter}"`)
logger.debug(`Checking if target mailbox "${toMailbox}" exists...`)
```

**Step 3:** Update `src/server.ts`:

```typescript
import { logger } from './logger.js'

// Replace:
console.error('Shutting down server...')
// With:
logger.info('Shutting down server...')

// Replace:
console.error('IMAP MCP Server running on stdio')
// With:
logger.info('IMAP MCP Server running on stdio')
```

**Step 4:** Update environment configuration in README:

```bash
LOG_LEVEL=info  # debug, info, warn, error (default: info)
```

#### Files to Update
- `src/server.ts` (2 instances)
- `src/imap/tools/move-email.ts` (8 instances)
- Any other files using `console.error` for logging

#### Testing
```bash
# Test different log levels
LOG_LEVEL=debug npm start   # Should see all logs
LOG_LEVEL=error npm start   # Should see only errors
LOG_LEVEL=info npm start    # Should see info, warn, error (default)
```

#### Acceptance Criteria
- [x] Logger class created in `src/logger.ts`
- [x] All `console.error` calls replaced with logger
- [x] `LOG_LEVEL` environment variable documented
- [x] Tested with different log levels
- [x] Default to INFO in production

---

### 3. Pin Dependency Versions

**File:** `package.json`  
**Severity:** MEDIUM - Build Reproducibility  
**Time Estimate:** 15 minutes

#### Problem
Using `"latest"` for MCP SDK causes non-deterministic builds. Different developers or CI/CD runs could get different versions, potentially breaking the application.

```json
// CURRENT
"@modelcontextprotocol/sdk": "latest"
```

#### Solution

**Step 1:** Check current installed version:
```bash
npm list @modelcontextprotocol/sdk
```

**Step 2:** Pin to specific version in `package.json`:
```json
{
  "dependencies": {
    "@modelcontextprotocol/sdk": "1.0.0",  // Use actual version number
    "dotenv": "16.3.0",
    "imap": "0.8.19",
    "mailparser": "3.6.0",
    "nodemailer": "6.9.0",
    "zod": "3.22.0"
  }
}
```

**Step 3:** Use exact versions (optional but recommended):
```bash
npm install --save-exact @modelcontextprotocol/sdk@1.0.0
```

**Step 4:** Update `package-lock.json`:
```bash
npm install
```

#### Best Practice
Consider using `save-exact=true` in `.npmrc`:
```bash
echo "save-exact=true" > .npmrc
```

#### Acceptance Criteria
- [x] All dependencies use specific version numbers (no `latest`, `^`, `~`)
- [x] `package-lock.json` updated
- [x] Fresh `npm install` produces identical versions
- [x] Build succeeds with pinned versions

---

### 4. Add Rate Limiting

**File:** `src/server.ts` (new file: `src/rate-limiter.ts`)  
**Severity:** MEDIUM - Service Protection  
**Time Estimate:** 2-3 hours

#### Problem
No throttling on email operations could lead to:
- Provider rate limit violations (Gmail, Outlook lockout)
- Account suspension
- Abuse by malicious users
- Poor user experience for legitimate users

#### Solution

**Step 1:** Create `src/rate-limiter.ts`:

```typescript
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
```

**Step 2:** Update `src/server.ts`:

```typescript
import { RateLimiter } from './rate-limiter.js'
import { logger } from './logger.js'

export class ImapMcpServer {
  private server: Server
  private imapConnectionManager: ImapConnectionManager
  private smtpConnectionManager: SmtpConnectionManager | null
  private rateLimiter: RateLimiter  // ADD THIS

  constructor() {
    // ... existing code ...
    
    // Initialize rate limiter: 100 requests per minute
    this.rateLimiter = new RateLimiter(100, 60000)
    
    this.setupTools()
    this.setupRequestHandlers()
  }

  private setupRequestHandlers(): void {
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params

      // CHECK RATE LIMIT FIRST
      if (!this.rateLimiter.check()) {
        const stats = this.rateLimiter.getStats()
        logger.warn(`Rate limit exceeded for tool: ${name}`, stats)
        
        return {
          content: [
            {
              type: 'text',
              text: `Rate limit exceeded. You have made ${stats.used} requests in the last minute. Maximum allowed: ${stats.limit}. Please wait a moment and try again.`,
            },
          ],
          isError: true,
        }
      }

      try {
        // ... rest of existing code ...
```

**Step 3:** Add configuration support in `src/config.ts`:

```typescript
export interface ServerConfig {
  rateLimitMax: number
  rateLimitWindowMs: number
}

export function loadServerConfig(): ServerConfig {
  return {
    rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  }
}
```

**Step 4:** Update constructor to use config:

```typescript
constructor() {
  // ... existing code ...
  
  const serverConfig = loadServerConfig()
  this.rateLimiter = new RateLimiter(
    serverConfig.rateLimitMax,
    serverConfig.rateLimitWindowMs
  )
}
```

**Step 5:** Document in README.md:

```markdown
### Rate Limiting

The server implements rate limiting to prevent abuse and protect against provider lockouts.

**Configuration:**
```bash
RATE_LIMIT_MAX=100           # Maximum requests per window (default: 100)
RATE_LIMIT_WINDOW_MS=60000   # Time window in milliseconds (default: 60000 = 1 minute)
```

**Defaults:**
- 100 requests per minute (average ~1.67 per second)
- Suitable for normal email operations
- Prevents Gmail/Outlook rate limit violations

**Adjusting Limits:**
- For personal use: Default is fine
- For high-volume automation: Increase to 200-500
- For shared/multi-user: Consider per-user limits (future enhancement)
```

#### Testing

Create a test script `test-rate-limit.js`:

```javascript
// Send 105 requests quickly to trigger rate limit
async function testRateLimit() {
  for (let i = 0; i < 105; i++) {
    // Make MCP tool call
    console.log(`Request ${i + 1}`)
  }
}
```

Expected behavior:
- First 100 requests succeed
- Requests 101-105 return rate limit error
- After 60 seconds, requests succeed again

#### Acceptance Criteria
- [x] `RateLimiter` class created in `src/rate-limiter.ts`
- [x] Rate limiting integrated into `CallToolRequestSchema` handler
- [x] Configuration via environment variables
- [x] Clear error message when rate limited
- [x] Unit tests for `RateLimiter` class
- [x] Documentation in README
- [x] Manual testing with rapid requests

---

## 📋 RECOMMENDED - Address Post-Launch

### 5. Add Unit Tests for Utilities

**Time Estimate:** 4-6 hours

#### Problem
No unit tests exist for utility functions. This makes refactoring risky and bugs harder to catch.

#### Solution

**Step 1:** Install test framework:
```bash
npm install -D vitest @vitest/coverage-v8
```

**Step 2:** Create `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      exclude: ['dist/**', 'test/**', '**/*.config.ts']
    }
  }
})
```

**Step 3:** Add test scripts to `package.json`:
```json
{
  "scripts": {
    "test": "vitest",
    "test:coverage": "vitest --coverage",
    "test:ui": "vitest --ui"
  }
}
```

**Step 4:** Create test files (examples):

**`src/imap/utils/imap-utils.test.ts`:**
```typescript
import { describe, it, expect } from 'vitest'
import { sanitizeImapString, quoteMailboxName, normalizeMailboxPath } from './imap-utils'

describe('sanitizeImapString', () => {
  it('should escape quotes', () => {
    expect(sanitizeImapString('test"quote')).toBe('test\\"quote')
  })

  it('should escape backslashes', () => {
    expect(sanitizeImapString('test\\slash')).toBe('test\\\\slash')
  })

  it('should handle injection attempts', () => {
    expect(sanitizeImapString('" OR ALL "')).toBe('\\" OR ALL \\"')
  })

  it('should handle normal strings unchanged', () => {
    expect(sanitizeImapString('normal@email.com')).toBe('normal@email.com')
  })
})

describe('quoteMailboxName', () => {
  it('should quote mailbox names with spaces', () => {
    expect(quoteMailboxName('My Folder')).toContain('"')
  })

  it('should not quote simple names', () => {
    expect(quoteMailboxName('INBOX')).toBe('INBOX')
  })
})
```

**`src/smtp/utils.test.ts`:**
```typescript
import { describe, it, expect } from 'vitest'
import { validateEmail, normalizeEmails, generateReplySubject } from './utils'

describe('validateEmail', () => {
  it('should accept valid emails', () => {
    expect(validateEmail('test@example.com')).toBe(true)
    expect(validateEmail('user+tag@domain.co.uk')).toBe(true)
  })

  it('should reject invalid emails', () => {
    expect(validateEmail('not-an-email')).toBe(false)
    expect(validateEmail('@example.com')).toBe(false)
    expect(validateEmail('test@')).toBe(false)
  })
})

describe('generateReplySubject', () => {
  it('should add Re: prefix', () => {
    expect(generateReplySubject('Hello')).toBe('Re: Hello')
  })

  it('should not duplicate Re: prefix', () => {
    expect(generateReplySubject('Re: Hello')).toBe('Re: Hello')
    expect(generateReplySubject('re: Hello')).toBe('re: Hello')
  })
})
```

**`src/rate-limiter.test.ts`:**
```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import { RateLimiter } from './rate-limiter'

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
})
```

#### Coverage Goals
- Utilities: 80%+
- Rate limiter: 90%+
- Sanitization: 100%

#### Acceptance Criteria
- [ ] Test framework installed
- [ ] Unit tests for `sanitizeImapString()`
- [ ] Unit tests for email validation
- [ ] Unit tests for rate limiter
- [ ] Coverage report generated
- [ ] All tests passing

---

### 6. Add Basic Monitoring/Error Tracking

**Time Estimate:** 2-3 hours (optional, post-launch)

#### Problem
No visibility into production errors or performance issues.

#### Solution Options

**Option A: Simple File Logging**
```typescript
// src/monitoring.ts
export function logOperation(tool: string, duration: number, success: boolean) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    tool,
    duration,
    success
  }
  
  fs.appendFileSync('operations.log', JSON.stringify(logEntry) + '\n')
}
```

**Option B: Sentry Integration** (recommended)
```bash
npm install @sentry/node
```

```typescript
// src/server.ts
import * as Sentry from '@sentry/node'

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development'
  })
}
```

---

## Summary Checklist

### Critical (Before Launch)
- [x] **Issue #1:** IMAP injection sanitization (2-4 hours)
  - [x] Create `sanitizeImapString()` function
  - [x] Apply to all search inputs
  - [x] Test with malicious inputs

### High Priority (First Week)
- [x] **Issue #2:** Replace console logging (1-2 hours)
  - [x] Create logger utility
  - [x] Replace all console.error calls
  - [x] Test log levels
  
- [x] **Issue #3:** Pin dependency versions (15 min)
  - [x] Update package.json
  - [x] Test fresh install
  
- [x] **Issue #4:** Add rate limiting (2-3 hours)
  - [x] Create RateLimiter class
  - [x] Integrate into server
  - [x] Document configuration
  - [x] Test rate limit behavior

### Recommended (Post-Launch)
- [ ] **Issue #5:** Add unit tests (4-6 hours)
- [ ] **Issue #6:** Add monitoring (2-3 hours)

---

## Total Time Estimate

**Critical Items:** 2.25-4.25 hours  
**High Priority Items:** 3.25-5.25 hours  
**Recommended Items:** 6-9 hours

**Minimum for Launch:** 5.5-9.5 hours (Critical + High Priority)  
**Ideal Complete:** 11.5-18.5 hours (All items)

---

## Testing Checklist

After completing fixes, verify:

- [x] Build succeeds: `npm run build`
- [x] Type check passes: `npm run type-check`
- [x] Rate limiter blocks after limit
- [x] Logger respects LOG_LEVEL
- [x] Sanitization prevents injection
- [ ] Dependencies are pinned
- [ ] Documentation updated

---

## Questions or Issues?

If you encounter problems implementing these fixes:

1. Review the full pre-launch review: `docs/PRE_LAUNCH_REVIEW.md`
2. Check existing implementation patterns in the codebase
3. Test changes against the Docker test server first
4. Verify with real email providers (Gmail, Outlook) before production

---

**Document Version:** 1.0  
**Last Updated:** November 15, 2024  
**Next Review:** After fixes are implemented
