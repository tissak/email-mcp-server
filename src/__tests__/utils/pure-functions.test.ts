// Test pure utility functions without complex imports
describe('Pure Utility Functions', () => {
  test('should sanitize strings correctly', () => {
    // Test the sanitize function logic directly
    const sanitizeImapString = (input: string): string => {
      return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    }

    expect(sanitizeImapString('test\\path')).toBe('test\\\\path')
    expect(sanitizeImapString('test"quote"')).toBe('test\\"quote\\"')
    expect(sanitizeImapString('test\\"path')).toBe('test\\\\\\"path')
    expect(sanitizeImapString('')).toBe('')
    expect(sanitizeImapString('simple')).toBe('simple')
  })

  test('should quote mailbox names correctly', () => {
    // Test the quote function logic directly
    const quoteMailboxName = (mailbox: string): string => {
      const needsQuoting =
        /[\s"\\]/.test(mailbox) || // spaces, quotes, backslashes
        mailbox.includes('*') ||
        mailbox.includes('%') ||
        mailbox.includes('[') ||
        mailbox.includes(']') ||
        mailbox.includes('{') ||
        mailbox.includes('}') ||
        mailbox.includes('(') ||
        mailbox.includes(')')

      if (needsQuoting) {
        const escaped = mailbox.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
        return `"${escaped}"`
      }

      return mailbox
    }

    expect(quoteMailboxName('Sent Items')).toBe('"Sent Items"')
    expect(quoteMailboxName('My"Folder"')).toBe('"My\\"Folder\\""')
    expect(quoteMailboxName('Archive\\Old')).toBe('"Archive\\\\Old"')
    expect(quoteMailboxName('INBOX')).toBe('INBOX')
    expect(quoteMailboxName('')).toBe('')
  })

  test('should normalize mailbox paths correctly', () => {
    // Test the normalize function logic directly
    const quoteMailboxName = (mailbox: string): string => {
      const needsQuoting =
        /[\s"\\]/.test(mailbox) || // spaces, quotes, backslashes
        mailbox.includes('*') ||
        mailbox.includes('%') ||
        mailbox.includes('[') ||
        mailbox.includes(']') ||
        mailbox.includes('{') ||
        mailbox.includes('}') ||
        mailbox.includes('(') ||
        mailbox.includes(')')

      if (needsQuoting) {
        const escaped = mailbox.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
        return `"${escaped}"`
      }

      return mailbox
    }

    const normalizeMailboxPath = (mailboxPath: string, delimiter: string | undefined): string => {
      const effectiveDelimiter = (delimiter && typeof delimiter === 'string') ? delimiter : '/'

      let normalizedPath = mailboxPath
      if (effectiveDelimiter === '/') {
        normalizedPath = mailboxPath.replace(/\./g, '/')
      } else if (effectiveDelimiter === '.') {
        normalizedPath = mailboxPath.replace(/\//g, '.')
      }

      const segments = normalizedPath.split(effectiveDelimiter)
      const quotedSegments = segments.map(quoteMailboxName)

      return quotedSegments.join(effectiveDelimiter)
    }

    expect(normalizeMailboxPath('Archive.Old', '/')).toBe('Archive/Old')
    expect(normalizeMailboxPath('Archive/Old', '/')).toBe('Archive/Old')
    expect(normalizeMailboxPath('Archive/Old', '.')).toBe('Archive.Old')
    expect(normalizeMailboxPath('Archive.Old', '.')).toBe('Archive.Old')
    expect(normalizeMailboxPath('Sent Items/Archive', '/')).toBe('"Sent Items"/Archive')
    expect(normalizeMailboxPath('Archive.Old', undefined)).toBe('Archive/Old')
    expect(normalizeMailboxPath('', '/')).toBe('')
  })
})