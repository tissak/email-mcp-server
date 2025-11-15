import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { ImapMcpError } from '../../types/index.js'
import { selectMailbox, moveEmail as moveEmailUtil } from '../utils/imap-utils.js'

export interface MoveEmailArgs {
  uid: number
  fromMailbox?: string
  toMailbox: string
}

export const moveEmailTool: Tool = {
  name: 'move_email',
  description: 'Move email to a different mailbox/folder',
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'number',
        description: 'Email UID to move',
      },
      fromMailbox: {
        type: 'string',
        description: 'Source mailbox name (default: INBOX)',
      },
      toMailbox: {
        type: 'string',
        description: 'Target mailbox name (e.g., "Archive", "Trash")',
      },
    },
    required: ['uid', 'toMailbox'],
  },
}

export async function handleMoveEmail(
   args: MoveEmailArgs,
   imap: Imap
 ): Promise<any> {
   try {
     const uid = args.uid
     const fromMailbox = args.fromMailbox || 'INBOX'
     const toMailbox = args.toMailbox
 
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
 
     if (!toMailbox || toMailbox.trim() === '') {
       return {
         content: [
           {
             type: 'text',
             text: 'Error: toMailbox is required and cannot be empty',
           },
         ],
         isError: true,
       }
     }
 
     if (fromMailbox === toMailbox) {
       return {
         content: [
           {
             type: 'text',
             text: 'Error: Source and target mailboxes cannot be the same',
           },
         ],
         isError: true,
       }
     }
 
     // Select source mailbox in READ-WRITE mode (false = writable)
     // This is critical! Must be false to allow modifications
     await selectMailbox(imap, fromMailbox, false)
 
     // Move the email
     await moveEmailUtil(imap, uid, fromMailbox, toMailbox)

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              uid,
              fromMailbox,
              toMailbox,
              success: true,
              message: `Email moved from ${fromMailbox} to ${toMailbox}`,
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
