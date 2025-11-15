import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { ImapMcpError } from '../../types/index.js'
import { searchEmails as searchEmailsUtil, selectMailbox } from '../utils/imap-utils.js'
import { parseEmail } from '../utils/email-parser.js'

export interface SearchEmailsArgs {
  mailbox?: string
  from?: string
  subject?: string
  unread?: boolean
  limit?: number
}

export const searchEmailsTool: Tool = {
  name: 'search_emails',
  description: 'Search emails by criteria (from, subject, unread status)',
  inputSchema: {
    type: 'object',
    properties: {
      mailbox: {
        type: 'string',
        description: 'Mailbox name (default: INBOX)',
      },
      from: {
        type: 'string',
        description: 'Search emails from a specific sender',
      },
      subject: {
        type: 'string',
        description: 'Search emails with specific subject text',
      },
      unread: {
        type: 'boolean',
        description: 'Filter unread emails only',
      },
      limit: {
        type: 'number',
        description: 'Maximum number of results (default: 50)',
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
    if (args.from) criteria.push(`FROM "${args.from}"`)
    if (args.subject) criteria.push(`SUBJECT "${args.subject}"`)
    if (args.unread) criteria.push('UNSEEN')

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
          subject: emailData.subject,
          date: emailData.date,
          flags: emailData.flags,
        })
      } catch (err) {
        // Skip emails that fail to parse
        console.error(`Failed to parse email ${uid}:`, err)
      }
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              mailbox,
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
