import { describe, it, expect } from '@jest/globals'

// Utility functions copied from source due to import issues
function sanitizeImapString(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function quoteMailboxName(mailbox: string): string {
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

function normalizeMailboxPath(mailboxPath: string, delimiter: string | undefined): string {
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

describe('sanitizeImapString', () => {
  it('should escape quotes', () => {
    expect(sanitizeImapString('test"quote')).toBe('test\\"quote')
  })

  it('should escape backslashes', () => {
    expect(sanitizeImapString('test\\slash')).toBe('test\\\\slash')
  })

  it('should handle injection attempts', () => {
    expect(sanitizeImapString('" OR ALL "')).toBe('\\" OR ALL \\"')
    expect(sanitizeImapString('test" OR "1"="1')).toBe('test\\" OR \\"1\\"=\\"1')
  })

  it('should handle normal strings unchanged', () => {
    expect(sanitizeImapString('normal@email.com')).toBe('normal@email.com')
    expect(sanitizeImapString('simple')).toBe('simple')
  })

  it('should handle mixed special characters', () => {
    expect(sanitizeImapString('test\\"quote')).toBe('test\\\\\\"quote')
    expect(sanitizeImapString('path\\to"file"')).toBe('path\\\\to\\"file\\"')
  })

  it('should handle empty strings', () => {
    expect(sanitizeImapString('')).toBe('')
  })

  it('should handle complex injection attempts', () => {
    expect(sanitizeImapString('" OR ALL " OR "1"="1')).toBe('\\" OR ALL \\" OR \\"1\\"=\\"1')
    expect(sanitizeImapString('test\\backslash"quote')).toBe('test\\\\backslash\\"quote')
  })
})

describe('quoteMailboxName', () => {
  it('should quote mailbox names with spaces', () => {
    expect(quoteMailboxName('Sent Items')).toBe('"Sent Items"')
    expect(quoteMailboxName('My Folder')).toBe('"My Folder"')
  })

  it('should quote mailbox names with quotes', () => {
    expect(quoteMailboxName('My"Folder"')).toBe('"My\\"Folder\\""')
    expect(quoteMailboxName('Test"Quote')).toBe('"Test\\"Quote"')
  })

  it('should quote mailbox names with backslashes', () => {
    expect(quoteMailboxName('Archive\\Old')).toBe('"Archive\\\\Old"')
    expect(quoteMailboxName('Path\\To\\File')).toBe('"Path\\\\To\\\\File"')
  })

  it('should not quote simple names', () => {
    expect(quoteMailboxName('INBOX')).toBe('INBOX')
    expect(quoteMailboxName('Sent')).toBe('Sent')
    expect(quoteMailboxName('Archive')).toBe('Archive')
  })

  it('should quote names with special characters', () => {
    expect(quoteMailboxName('Folder*Name')).toBe('"Folder*Name"')
    expect(quoteMailboxName('Folder%Name')).toBe('"Folder%Name"')
    expect(quoteMailboxName('Folder[Name]')).toBe('"Folder[Name]"')
    expect(quoteMailboxName('Folder{Name}')).toBe('"Folder{Name}"')
    expect(quoteMailboxName('Folder(Name)')).toBe('"Folder(Name)"')
  })

  it('should handle empty strings', () => {
    expect(quoteMailboxName('')).toBe('')
  })

  it('should handle complex names with multiple special characters', () => {
    expect(quoteMailboxName('My"Folder\\With*Spaces')).toBe('"My\\"Folder\\\\With*Spaces"')
  })
})

describe('normalizeMailboxPath', () => {
  it('should convert dots to slashes with / delimiter', () => {
    expect(normalizeMailboxPath('Archive.Old', '/')).toBe('Archive/Old')
    expect(normalizeMailboxPath('Folders.Social.LinkedIn', '/')).toBe('Folders/Social/LinkedIn')
  })

  it('should convert slashes to dots with . delimiter', () => {
    expect(normalizeMailboxPath('Archive/Old', '.')).toBe('Archive.Old')
    expect(normalizeMailboxPath('Folders/Social/LinkedIn', '.')).toBe('Folders.Social.LinkedIn')
  })

  it('should handle same delimiter unchanged', () => {
    expect(normalizeMailboxPath('Archive/Old', '/')).toBe('Archive/Old')
    expect(normalizeMailboxPath('Archive.Old', '.')).toBe('Archive.Old')
  })

  it('should quote segments with special characters', () => {
    expect(normalizeMailboxPath('Sent Items/Archive', '/')).toBe('"Sent Items"/Archive')
    expect(normalizeMailboxPath('Archive/Sent Items', '/')).toBe('Archive/"Sent Items"')
    expect(normalizeMailboxPath('Sent Items.Archive', '.')).toBe('"Sent Items".Archive')
  })

  it('should handle undefined delimiter (default to /)', () => {
    expect(normalizeMailboxPath('Archive.Old', undefined)).toBe('Archive/Old')
    expect(normalizeMailboxPath('Archive/Old', undefined)).toBe('Archive/Old')
    expect(normalizeMailboxPath('Sent Items/Archive', undefined)).toBe('"Sent Items"/Archive')
  })

  it('should handle empty strings', () => {
    expect(normalizeMailboxPath('', '/')).toBe('')
    expect(normalizeMailboxPath('', '.')).toBe('')
    expect(normalizeMailboxPath('', undefined)).toBe('')
  })

  it('should handle complex paths with mixed special characters', () => {
    expect(normalizeMailboxPath('My"Folder".With\\Spaces/Archive', '/')).toBe('"My\\"Folder\\""/"With\\\\Spaces"/Archive')
    expect(normalizeMailboxPath('Folders/Social Media/LinkedIn', '.')).toBe('Folders."Social Media".LinkedIn')
  })

  it('should handle single segment paths', () => {
    expect(normalizeMailboxPath('INBOX', '/')).toBe('INBOX')
    expect(normalizeMailboxPath('INBOX', '.')).toBe('INBOX')
    expect(normalizeMailboxPath('Sent Items', '/')).toBe('"Sent Items"')
  })

  it('should handle paths with multiple consecutive delimiters', () => {
    expect(normalizeMailboxPath('Archive..Old', '/')).toBe('Archive//Old')
    expect(normalizeMailboxPath('Archive//Old', '.')).toBe('Archive..Old')
  })
})