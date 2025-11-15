import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { ImapMcpError } from '../../types/index.js'
import { selectMailbox } from '../utils/imap-utils.js'
import { parseEmail } from '../utils/email-parser.js'

export interface FetchEmailArgs {
  uid: number
  mailbox?: string
}

export const fetchEmailTool: Tool = {
  name: 'fetch_email',
  description: 'Fetch full email content by UID',
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'number',
        description: 'Email UID',
      },
      mailbox: {
        type: 'string',
        description: 'Mailbox name (default: INBOX)',
      },
    },
    required: ['uid'],
  },
}

export async function handleFetchEmail(
  args: FetchEmailArgs,
  imap: Imap
): Promise<any> {
  try {
    const mailbox = args.mailbox || 'INBOX'
    const uid = args.uid

    if (!Number.isInteger(uid) || uid < 0) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: UID must be a positive integer',
          },
        ],
        isError: true,
      }
    }

    // Select mailbox
    await selectMailbox(imap, mailbox)

    // Fetch email
    const email = await parseEmail(imap, uid)

    // Limit text preview for large bodies
    let textPreview = email.body?.text || ''
    if (textPreview.length > 5000) {
      textPreview = textPreview.substring(0, 5000) + '\n\n[... truncated ...]'
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              uid: email.uid,
              messageId: email.messageId,
              from: email.from,
              to: email.to,
              subject: email.subject,
              date: email.date,
              flags: email.flags,
              bodyPreview: {
                text: textPreview,
                htmlAvailable: !!(email.body?.html),
              },
              attachments: email.attachments?.map((a) => ({
                filename: a.filename,
                contentType: a.contentType,
                size: a.size,
              })),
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
