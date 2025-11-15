/**
 * Type definitions for IMAP MCP Server
 */

export interface ImapConfig {
  host: string
  port: number
  user: string
  password: string
  tls: boolean
  readOnly?: boolean // Read-only mode (prevent write operations)
  tlsOptions?: {
    rejectUnauthorized?: boolean
  }
  // STARTTLS mode: when true, starts unencrypted then upgrades via STARTTLS
  // Set to true for Proton Bridge (port 1143) or other STARTTLS-requiring servers
  starttls?: boolean
}

export interface SmtpConfig {
  host: string
  port: number
  user: string
  password: string
  secure: boolean // Use SSL/TLS from start
  tls?: boolean // Upgrade with STARTTLS
  readOnly?: boolean // Read-only mode (prevent sending)
  tlsOptions?: {
    rejectUnauthorized?: boolean
  }
}

export interface EmailAddress {
  name: string
  address: string
}

export interface Attachment {
  filename: string
  contentType: string
  size: number
  contentId?: string
}

export interface EmailMessage {
  id: string
  uid: number
  messageId: string
  date: string
  from: EmailAddress[]
  to: EmailAddress[]
  subject: string
  body: {
    text: string
    html: string
  }
  attachments: Attachment[]
  flags: string[]
  mailbox: string
}

export interface SearchCriteria {
  from?: string
  to?: string
  subject?: string
  body?: string
  since?: string // ISO date
  before?: string // ISO date
  unread?: boolean
  flagged?: boolean
}

export interface Mailbox {
  name: string
  flags: string[]
  // delim may be undefined from some IMAP servers (e.g., Proton Bridge)
  // When undefined, should be treated as '/' per RFC3501
  delim: string | undefined
  children: number
  parent: number
  attribs: string[]
  messages?: number
  unread?: number
  // Full path to the mailbox (e.g., "Folders/Social Media/LinkedIn")
  // Enables proper validation of nested folder operations
  fullPath: string
}

export interface SendEmailOptions {
  to: string | string[] // Recipients
  cc?: string | string[] // Carbon copy
  bcc?: string | string[] // Blind carbon copy
  subject: string
  text?: string // Plain text body
  html?: string // HTML body
  attachments?: Array<{
    filename: string
    content: Buffer | string
    contentType?: string
  }>
  replyTo?: string
  inReplyTo?: string // Message ID to reply to
  references?: string[] // Message IDs for threading
}

export interface DraftOptions extends SendEmailOptions {
  mailbox?: string // Draft folder (defaults to 'Drafts')
}

export interface ReplyOptions {
  messageId: string // Message ID to reply to
  replyAll?: boolean // Reply to all recipients
  subject?: string // Override subject (auto-generates if not provided)
  text?: string // Reply body (plain text)
  html?: string // Reply body (HTML)
  attachments?: Array<{
    filename: string
    content: Buffer | string
    contentType?: string
  }>
}

export interface SendResult {
  messageId: string
  timestamp: string
  recipients: string[]
}

export class ImapMcpError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message)
    this.name = 'ImapMcpError'
  }
}

export class SmtpMcpError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message)
    this.name = 'SmtpMcpError'
  }
}

export const ERROR_CODES = {
  CONNECTION_FAILED: 'CONNECTION_FAILED',
  AUTHENTICATION_FAILED: 'AUTHENTICATION_FAILED',
  MAILBOX_NOT_FOUND: 'MAILBOX_NOT_FOUND',
  MESSAGE_NOT_FOUND: 'MESSAGE_NOT_FOUND',
  SEARCH_FAILED: 'SEARCH_FAILED',
  INVALID_CRITERIA: 'INVALID_CRITERIA',
  FETCH_FAILED: 'FETCH_FAILED',
  MARK_FAILED: 'MARK_FAILED',
  READ_ONLY_MODE: 'READ_ONLY_MODE',
  SEND_FAILED: 'SEND_FAILED',
  INVALID_EMAIL: 'INVALID_EMAIL',
  DRAFT_CREATION_FAILED: 'DRAFT_CREATION_FAILED',
  REPLY_FAILED: 'REPLY_FAILED',
} as const
