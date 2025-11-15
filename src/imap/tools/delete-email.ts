import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { ImapMcpError } from '../../types/index.js'
import { ImapConnectionManager } from '../connection-manager.js'
import { selectMailbox, deleteEmail as deleteEmailUtil } from '../utils/imap-utils.js'

export interface DeleteEmailArgs {
  uid: number
  mailbox?: string
  permanent?: boolean
}

export const deleteEmailTool: Tool = {
  name: 'delete_email',
  description: 'Delete an email (marks as deleted and expunges, or moves to Trash)',
  inputSchema: {
    type: 'object',
    properties: {
      uid: {
        type: 'number',
        description: 'Email UID to delete',
      },
      mailbox: {
        type: 'string',
        description: 'Mailbox name (default: INBOX)',
      },
      permanent: {
        type: 'boolean',
        description: 'Permanently delete (true) or move to Trash (false, default)',
      },
    },
    required: ['uid'],
  },
}

export async function handleDeleteEmail(
   args: DeleteEmailArgs,
   imap: Imap,
   connectionManager: ImapConnectionManager
 ): Promise<any> {
   try {
     const uid = args.uid
     const mailbox = args.mailbox || 'INBOX'
     const permanent = args.permanent || false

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

      // Select mailbox in READ-WRITE mode (false = writable)
      // This is critical! Must be false to allow modifications
      await selectMailbox(imap, mailbox, false)

     // Delete the email
     if (permanent) {
       // Permanent deletion
       await deleteEmailUtil(imap, uid, mailbox)
       return {
         content: [
           {
             type: 'text',
             text: JSON.stringify(
               {
                 uid,
                 mailbox,
                 permanent: true,
                 success: true,
                 message: `Email permanently deleted from ${mailbox}`,
               },
               null,
               2
             ),
           },
         ],
       }
     } else {
       // Move to Trash instead
       const { moveEmail: moveEmailUtil } = await import(
         '../utils/imap-utils.js'
       )
       const delimiter = connectionManager.getDelimiter()
       await moveEmailUtil(imap, uid, mailbox, 'Trash', delimiter)
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                uid,
                mailbox,
                permanent: false,
                success: true,
                message: `Email moved to Trash from ${mailbox}`,
              },
              null,
              2
            ),
          },
        ],
      }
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
