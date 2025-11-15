import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { ImapMcpError } from '../../types/index.js'
import { selectMailbox, setEmailFlags } from '../utils/imap-utils.js'

export interface MarkEmailArgs {
  uid: number
  mailbox?: string
  read?: boolean
  flagged?: boolean
}

export const markEmailTool: Tool = {
  name: 'mark_email',
  description: 'Mark email as read/unread or flagged/unflagged',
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
      read: {
        type: 'boolean',
        description: 'Mark as read (true) or unread (false)',
      },
      flagged: {
        type: 'boolean',
        description: 'Mark as flagged (true) or unflagged (false)',
      },
    },
    required: ['uid'],
  },
}

export async function handleMarkEmail(
  args: MarkEmailArgs,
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

    // Ensure at least one action is specified
    if (args.read === undefined && args.flagged === undefined) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: Must specify either read or flagged parameter',
          },
        ],
        isError: true,
      }
    }

     // Select mailbox in READ-WRITE mode (false = writable)
     // This is critical! Must be false to allow modifications
     await selectMailbox(imap, mailbox, false)

    const changes: string[] = []

    // Handle read/unread
    if (args.read !== undefined) {
      const flag = args.read ? '\\Seen' : ''
      const mode = args.read ? '+' : '-'
      await setEmailFlags(imap, uid, ['\\Seen'], mode as '+' | '-')
      changes.push(args.read ? 'marked as read' : 'marked as unread')
    }

    // Handle flagged/unflagged
    if (args.flagged !== undefined) {
      const mode = args.flagged ? '+' : '-'
      await setEmailFlags(imap, uid, ['\\Flagged'], mode as '+' | '-')
      changes.push(args.flagged ? 'marked as flagged' : 'unflagged')
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              uid,
              mailbox,
              changes,
              success: true,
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
