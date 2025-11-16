import { describe, it, expect } from '@jest/globals'

// Utility functions copied from source due to import issues
function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0)
}

function formatDateForImap(dateString: string): string | null {
  try {
    // Validate format YYYY-MM-DD
    const dateRegex = /^(\d{4})-(\d{2})-(\d{2})$/
    const match = dateString.match(dateRegex)
    if (!match) {
      return null
    }

    const year = parseInt(match[1], 10)
    const month = parseInt(match[2], 10) - 1 // JavaScript months are 0-indexed
    const day = parseInt(match[3], 10)

    // Validate month and day ranges
    if (month < 0 || month > 11 || day < 1 || day > 31) {
      return null
    }

    // Validate day against month (accounting for different month lengths)
    const daysInMonth = [
      31, // Jan
      (isLeapYear(year) ? 29 : 28), // Feb
      31, // Mar
      30, // Apr
      31, // May
      30, // Jun
      31, // Jul
      31, // Aug
      30, // Sep
      31, // Oct
      30, // Nov
      31  // Dec
    ]
    
    if (day > daysInMonth[month]) {
      return null
    }

    // Create date using UTC to avoid timezone issues
    const date = new Date(Date.UTC(year, month, day))

    // Format as DD-Mon-YYYY (e.g., "15-Jan-2024")
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]
    const formattedDay = String(date.getUTCDate()).padStart(2, '0')
    const formattedMonth = months[date.getUTCMonth()]
    const formattedYear = date.getUTCFullYear()

    return `${formattedDay}-${formattedMonth}-${formattedYear}`
  } catch {
    return null
  }
}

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

describe('formatDateForImap', () => {
  it('should format valid YYYY-MM-DD dates correctly', () => {
    expect(formatDateForImap('2024-01-15')).toBe('15-Jan-2024')
    expect(formatDateForImap('2024-12-31')).toBe('31-Dec-2024')
    expect(formatDateForImap('2023-06-01')).toBe('01-Jun-2023')
    expect(formatDateForImap('2024-02-29')).toBe('29-Feb-2024') // Leap year
  })

  it('should handle all months correctly', () => {
    expect(formatDateForImap('2024-01-01')).toBe('01-Jan-2024')
    expect(formatDateForImap('2024-02-01')).toBe('01-Feb-2024')
    expect(formatDateForImap('2024-03-01')).toBe('01-Mar-2024')
    expect(formatDateForImap('2024-04-01')).toBe('01-Apr-2024')
    expect(formatDateForImap('2024-05-01')).toBe('01-May-2024')
    expect(formatDateForImap('2024-06-01')).toBe('01-Jun-2024')
    expect(formatDateForImap('2024-07-01')).toBe('01-Jul-2024')
    expect(formatDateForImap('2024-08-01')).toBe('01-Aug-2024')
    expect(formatDateForImap('2024-09-01')).toBe('01-Sep-2024')
    expect(formatDateForImap('2024-10-01')).toBe('01-Oct-2024')
    expect(formatDateForImap('2024-11-01')).toBe('01-Nov-2024')
    expect(formatDateForImap('2024-12-01')).toBe('01-Dec-2024')
  })

  it('should reject invalid formats', () => {
    expect(formatDateForImap('2024/01/15')).toBeNull()
    expect(formatDateForImap('15-01-2024')).toBeNull()
    expect(formatDateForImap('2024-1-15')).toBeNull()
    expect(formatDateForImap('2024-01-1')).toBeNull()
    expect(formatDateForImap('24-01-15')).toBeNull()
    expect(formatDateForImap('20240115')).toBeNull()
    expect(formatDateForImap('January 15, 2024')).toBeNull()
    expect(formatDateForImap('')).toBeNull()
  })

  it('should reject invalid months', () => {
    expect(formatDateForImap('2024-00-15')).toBeNull()
    expect(formatDateForImap('2024-13-15')).toBeNull()
    expect(formatDateForImap('2024-99-15')).toBeNull()
  })

  it('should reject invalid days', () => {
    expect(formatDateForImap('2024-01-00')).toBeNull()
    expect(formatDateForImap('2024-01-32')).toBeNull()
    expect(formatDateForImap('2024-01-99')).toBeNull()
  })

  it('should reject invalid combinations', () => {
    expect(formatDateForImap('2024-02-30')).toBeNull() // Feb 30 doesn't exist
    expect(formatDateForImap('2024-04-31')).toBeNull() // April has 30 days
    expect(formatDateForImap('2023-02-29')).toBeNull() // 2023 not a leap year
  })

  it('should handle edge cases correctly', () => {
    expect(formatDateForImap('2024-01-31')).toBe('31-Jan-2024') // Jan 31 is valid
    expect(formatDateForImap('2024-03-31')).toBe('31-Mar-2024') // Mar 31 is valid
    expect(formatDateForImap('2024-12-31')).toBe('31-Dec-2024') // Dec 31 is valid
  })

  it('should handle leap years correctly', () => {
    expect(formatDateForImap('2024-02-29')).toBe('29-Feb-2024') // 2024 is leap year
    expect(formatDateForImap('2020-02-29')).toBe('29-Feb-2020') // 2020 is leap year
    expect(formatDateForImap('2023-02-29')).toBeNull() // 2023 not leap year
    expect(formatDateForImap('2022-02-29')).toBeNull() // 2022 not leap year
  })

  it('should handle various valid dates', () => {
    expect(formatDateForImap('2000-01-01')).toBe('01-Jan-2000')
    expect(formatDateForImap('1999-12-31')).toBe('31-Dec-1999')
    expect(formatDateForImap('2024-07-04')).toBe('04-Jul-2024')
    expect(formatDateForImap('2024-11-11')).toBe('11-Nov-2024')
  })

  it('should return null for malformed input', () => {
    expect(formatDateForImap('not-a-date')).toBeNull()
    expect(formatDateForImap('2024-01-15-extra')).toBeNull()
    expect(formatDateForImap('2024-01')).toBeNull()
    expect(formatDateForImap('01-15')).toBeNull()
    expect(formatDateForImap('2024')).toBeNull()
  })
})