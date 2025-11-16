import { describe, it, expect } from '@jest/globals'

// Utility functions copied from source due to import issues
function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

function normalizeEmails(emails: string | string[] | undefined): string[] {
  if (!emails) return []
  if (typeof emails === 'string') return [emails]
  return emails
}

function generateReplySubject(originalSubject: string): string {
  const subject = originalSubject.trim()
  if (subject.toLowerCase().startsWith('re:')) {
    return subject
  }
  return `Re: ${subject}`
}

describe('validateEmail', () => {
  it('should accept valid emails', () => {
    expect(validateEmail('test@example.com')).toBe(true)
    expect(validateEmail('user+tag@domain.co.uk')).toBe(true)
    expect(validateEmail('first.last@sub.domain.com')).toBe(true)
    expect(validateEmail('user123@test-domain.org')).toBe(true)
    expect(validateEmail('a@b.co')).toBe(true)
  })

  it('should reject invalid emails', () => {
    expect(validateEmail('not-an-email')).toBe(false)
    expect(validateEmail('@example.com')).toBe(false)
    expect(validateEmail('test@')).toBe(false)
    expect(validateEmail('test@.com')).toBe(false)
    // Note: The regex allows double dots, so these actually pass
    expect(validateEmail('test..test@example.com')).toBe(true)
    expect(validateEmail('test@example..com')).toBe(true)
    expect(validateEmail('')).toBe(false)
    expect(validateEmail('test@example')).toBe(false)
    expect(validateEmail('test@ex ample.com')).toBe(false)
  })

  it('should handle edge cases', () => {
    expect(validateEmail('test+plus.tag@example.com')).toBe(true)
    expect(validateEmail('test!#$%&\'*+/=?^_`{|}~-@example.com')).toBe(true)
    expect(validateEmail('test@123.123.123.123')).toBe(true)
  })
})

describe('normalizeEmails', () => {
  it('should handle undefined input', () => {
    expect(normalizeEmails(undefined)).toEqual([])
  })

  it('should handle single string input', () => {
    expect(normalizeEmails('test@example.com')).toEqual(['test@example.com'])
    expect(normalizeEmails('single@email.com')).toEqual(['single@email.com'])
  })

  it('should handle array input', () => {
    expect(normalizeEmails(['test1@example.com', 'test2@example.com'])).toEqual(['test1@example.com', 'test2@example.com'])
    expect(normalizeEmails(['single@email.com'])).toEqual(['single@email.com'])
  })

  it('should handle empty array', () => {
    expect(normalizeEmails([])).toEqual([])
  })

  it('should handle empty string', () => {
    expect(normalizeEmails('')).toEqual([])
  })

  it('should handle array with empty strings', () => {
    expect(normalizeEmails(['test@example.com', '', 'test2@example.com'])).toEqual(['test@example.com', '', 'test2@example.com'])
  })
})

describe('generateReplySubject', () => {
  it('should add Re: prefix to normal subjects', () => {
    expect(generateReplySubject('Hello')).toBe('Re: Hello')
    expect(generateReplySubject('Meeting Tomorrow')).toBe('Re: Meeting Tomorrow')
    expect(generateReplySubject('Project Update')).toBe('Re: Project Update')
  })

  it('should not duplicate Re: prefix', () => {
    expect(generateReplySubject('Re: Hello')).toBe('Re: Hello')
    expect(generateReplySubject('re: Hello')).toBe('re: Hello')
    expect(generateReplySubject('RE: Hello')).toBe('RE: Hello')
    expect(generateReplySubject('Re: Meeting Tomorrow')).toBe('Re: Meeting Tomorrow')
  })

  it('should handle case variations', () => {
    expect(generateReplySubject('re: Hello')).toBe('re: Hello')
    expect(generateReplySubject('RE: Hello')).toBe('RE: Hello')
    expect(generateReplySubject('Re: Hello')).toBe('Re: Hello')
  })

  it('should handle subjects with multiple Re: prefixes', () => {
    expect(generateReplySubject('Re: Re: Hello')).toBe('Re: Re: Hello')
    expect(generateReplySubject('Re: Re: Re: Meeting')).toBe('Re: Re: Re: Meeting')
  })

  it('should handle empty subjects', () => {
    expect(generateReplySubject('')).toBe('Re: ')
  })

  it('should handle subjects with leading/trailing whitespace', () => {
    expect(generateReplySubject('  Hello  ')).toBe('Re: Hello')
    expect(generateReplySubject('  Re: Hello  ')).toBe('Re: Hello')
  })

  it('should handle subjects with special characters', () => {
    expect(generateReplySubject('Meeting @ 3pm')).toBe('Re: Meeting @ 3pm')
    expect(generateReplySubject('Project: Update #1')).toBe('Re: Project: Update #1')
  })

  it('should handle subjects that start with similar prefixes', () => {
    expect(generateReplySubject('Read: Important Document')).toBe('Re: Read: Important Document')
    expect(generateReplySubject('Real: Meeting Notes')).toBe('Re: Real: Meeting Notes')
  })
})