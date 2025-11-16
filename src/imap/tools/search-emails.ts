import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { ImapMcpError } from '../../types/index.js'
import { searchEmails as searchEmailsUtil, selectMailbox, sanitizeImapString } from '../utils/imap-utils.js'
import { parseEmail } from '../utils/email-parser.js'
import { logger } from '../../logger.js'

/**
 * Checks if a year is a leap year
 */
function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0)
}

/**
 * Formats a date string from YYYY-MM-DD to IMAP-compatible format (DD-Mon-YYYY).
 * Uses UTC to avoid timezone-related date shifts
 */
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

export interface SearchEmailsArgs {
  mailbox?: string
  from?: string
  to?: string
  cc?: string
  bcc?: string
  subject?: string
  body?: string
  unread?: boolean
  flagged?: boolean
  draft?: boolean
  answered?: boolean
  since?: string
  before?: string
  on?: string
  limit?: number
}

export const searchEmailsTool: Tool = {
  name: 'search_emails',
  description: 'Search emails by multiple criteria: sender, recipients, subject, body content, status, flags, and dates. Supports partial email address matching and domain searches.',
  inputSchema: {
    type: 'object',
    properties: {
      mailbox: {
        type: 'string',
        description: 'Mailbox name (default: INBOX). Use "INBOX", "Sent", "Drafts", etc.',
      },
      from: {
        type: 'string',
        description: 'Search emails from a specific sender. Supports partial matching and domain searches (e.g., "user@example.com", "example.com", or "john").',
      },
      to: {
        type: 'string',
        description: 'Search emails sent to a specific recipient. Supports partial matching and domain searches.',
      },
      cc: {
        type: 'string',
        description: 'Search emails CC\'d to a specific recipient. Supports partial matching.',
      },
      bcc: {
        type: 'string',
        description: 'Search emails BCC\'d to a specific recipient. Supports partial matching.',
      },
      subject: {
        type: 'string',
        description: 'Search emails with specific subject text. Supports partial matching.',
      },
      body: {
        type: 'string',
        description: 'Search for text in the email body content.',
      },
      unread: {
        type: 'boolean',
        description: 'Filter unread emails only (true = unread, false = read).',
      },
      flagged: {
        type: 'boolean',
        description: 'Filter flagged/starred emails only.',
      },
      draft: {
        type: 'boolean',
        description: 'Filter draft emails only.',
      },
      answered: {
        type: 'boolean',
        description: 'Filter replied-to emails only.',
      },
      since: {
        type: 'string',
        description: 'Search for emails on or after this date (format: YYYY-MM-DD, e.g., "2024-01-15").',
      },
      before: {
        type: 'string',
        description: 'Search for emails before this date (format: YYYY-MM-DD, e.g., "2024-12-31").',
      },
      on: {
        type: 'string',
        description: 'Search for emails on a specific date (format: YYYY-MM-DD, e.g., "2024-06-15").',
      },
      limit: {
        type: 'number',
        description: 'Maximum number of results to return (default: 50).',
      },
    },
  },
}

export async function handleSearchEmails(
  args: SearchEmailsArgs,
  imap: Imap
): Promise<any> {
  try {
    const mailbox = args.mailbox || 'INBOX'
    const limit = args.limit || 50

    // Select the mailbox
    await selectMailbox(imap, mailbox)

    // Build search criteria
    const criteria: string[] = []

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

    // Status flags
    if (args.unread === true) criteria.push('UNSEEN')
    if (args.unread === false) criteria.push('SEEN')
    if (args.flagged === true) criteria.push('FLAGGED')
    if (args.flagged === false) criteria.push('UNFLAGGED')
    if (args.draft === true) criteria.push('DRAFT')
    if (args.draft === false) criteria.push('UNDRAFT')
    if (args.answered === true) criteria.push('ANSWERED')
    if (args.answered === false) criteria.push('UNANSWERED')

    // Date criteria
    if (args.since) {
      const formattedDate = formatDateForImap(args.since)
      if (formattedDate) {
        criteria.push(`SINCE ${formattedDate}`)
      } else {
        logger.warn(`Invalid 'since' date format: ${args.since}. Expected YYYY-MM-DD format (e.g., "2024-01-15")`)
      }
    }
    if (args.before) {
      const formattedDate = formatDateForImap(args.before)
      if (formattedDate) {
        criteria.push(`BEFORE ${formattedDate}`)
      } else {
        logger.warn(`Invalid 'before' date format: ${args.before}. Expected YYYY-MM-DD format (e.g., "2024-12-31")`)
      }
    }
    if (args.on) {
      const formattedDate = formatDateForImap(args.on)
      if (formattedDate) {
        criteria.push(`ON ${formattedDate}`)
      } else {
        logger.warn(`Invalid 'on' date format: ${args.on}. Expected YYYY-MM-DD format (e.g., "2024-06-15")`)
      }
    }

    // Default to ALL if no criteria specified
    if (criteria.length === 0) {
      criteria.push('ALL')
    }

    // Perform search
    const results = await searchEmailsUtil(imap, criteria)

    // Fetch basic info for each result (limited by limit)
    const uids = results.slice(0, limit)
    const emails = []

    for (const uid of uids) {
      try {
        const emailData = await parseEmail(imap, uid)
        emails.push({
          uid,
          from: emailData.from,
          to: emailData.to,
          subject: emailData.subject,
          date: emailData.date,
          flags: emailData.flags,
        })
      } catch (err) {
        // Skip emails that fail to parse
        logger.error(`Failed to parse email ${uid}`, err)
      }
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              mailbox,
              criteria: criteria.length > 0 ? criteria : ['ALL'],
              totalFound: results.length,
              returned: emails.length,
              emails,
            },
            null,
            2
          ),
        },
      ],
    }
  } catch (err) {
    if (err instanceof ImapMcpError) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${err.message}`,
          },
        ],
        isError: true,
      }
    }
    return {
      content: [
        {
          type: 'text',
          text: `Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
      isError: true,
    }
  }
}
