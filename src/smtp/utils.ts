import { Transporter } from 'nodemailer'
import { SendEmailOptions, DraftOptions, ReplyOptions, SmtpMcpError, SendResult, ERROR_CODES, EmailMessage } from '../types/index.js'

/**
 * Validate email addresses
 */
export function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Normalize email addresses to array
 */
export function normalizeEmails(emails: string | string[] | undefined): string[] {
  if (!emails) return []
  if (typeof emails === 'string') return [emails]
  return emails
}

/**
 * Validate SendEmailOptions
 */
export function validateSendOptions(options: SendEmailOptions): void {
  if (!options.to || options.to.length === 0) {
    throw new SmtpMcpError(
      'At least one recipient (to) is required',
      ERROR_CODES.INVALID_EMAIL,
      { field: 'to' }
    )
  }

  if (!options.subject || options.subject.trim().length === 0) {
    throw new SmtpMcpError(
      'Subject is required',
      ERROR_CODES.INVALID_EMAIL,
      { field: 'subject' }
    )
  }

  if (!options.text && !options.html) {
    throw new SmtpMcpError(
      'At least one of text or html body is required',
      ERROR_CODES.INVALID_EMAIL,
      { field: 'body' }
    )
  }

  // Validate all recipient addresses
  const allRecipients = [
    ...normalizeEmails(options.to),
    ...normalizeEmails(options.cc),
    ...normalizeEmails(options.bcc),
  ]

  for (const email of allRecipients) {
    if (!validateEmail(email)) {
      throw new SmtpMcpError(
        `Invalid email address: ${email}`,
        ERROR_CODES.INVALID_EMAIL,
        { email }
      )
    }
  }
}

/**
 * Send an email
 */
export async function sendEmail(
  transporter: Transporter,
  senderEmail: string,
  options: SendEmailOptions
): Promise<SendResult> {
  try {
    validateSendOptions(options)

    const info = await transporter.sendMail({
      from: senderEmail,
      to: normalizeEmails(options.to).join(', '),
      cc: normalizeEmails(options.cc).join(', '),
      bcc: normalizeEmails(options.bcc).join(', '),
      subject: options.subject,
      text: options.text,
      html: options.html,
      attachments: options.attachments,
      replyTo: options.replyTo,
      inReplyTo: options.inReplyTo,
      references: options.references,
    })

    return {
      messageId: info.messageId || '',
      timestamp: new Date().toISOString(),
      recipients: normalizeEmails(options.to),
    }
  } catch (err) {
    throw new SmtpMcpError(
      `Failed to send email: ${err instanceof Error ? err.message : String(err)}`,
      ERROR_CODES.SEND_FAILED,
      { originalError: err }
    )
  }
}

/**
 * Format email for reply (strip original message, add markers)
 */
export function formatReplyBody(
  originalMessage: Partial<EmailMessage>,
  replyBody: string,
  isHtml: boolean = false
): string {
  const date = new Date(originalMessage.date || Date.now()).toLocaleString()
  const fromStr = originalMessage.from?.[0]?.address || 'unknown'
  const separator = isHtml ? '<br/>' : '\n'

  const quoteLine = isHtml
    ? `<p><br/>On ${date}, ${fromStr} wrote:</p><blockquote style="margin-left: 1em; padding-left: 1em; border-left: 2px solid #ccc;">`
    : `\n\nOn ${date}, ${fromStr} wrote:\n> `

  const closeQuote = isHtml ? '</blockquote>' : ''

  return isHtml
    ? `${replyBody}${quoteLine}${(originalMessage.body?.html || originalMessage.body?.text || '').substring(0, 500)}${closeQuote}`
    : `${replyBody}${quoteLine}${(originalMessage.body?.text || '').substring(0, 500)}`
}

/**
 * Generate a reply subject
 */
export function generateReplySubject(originalSubject: string): string {
  const subject = originalSubject.trim()
  if (subject.toLowerCase().startsWith('re:')) {
    return subject
  }
  return `Re: ${subject}`
}

/**
 * Validate ReplyOptions
 */
export function validateReplyOptions(options: ReplyOptions): void {
  if (!options.messageId || options.messageId.trim().length === 0) {
    throw new SmtpMcpError(
      'messageId is required',
      ERROR_CODES.REPLY_FAILED,
      { field: 'messageId' }
    )
  }

  if (!options.text && !options.html) {
    throw new SmtpMcpError(
      'At least one of text or html body is required',
      ERROR_CODES.REPLY_FAILED,
      { field: 'body' }
    )
  }
}
