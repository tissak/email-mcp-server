import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { Mailbox, ImapMcpError } from '../../types/index.js'
import { listMailboxes as listMailboxesUtil } from '../utils/imap-utils.js'

export const listMailboxesTool: Tool = {
  name: 'list_mailboxes',
  description: 'List all available mailboxes/folders on the IMAP server',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
}

export async function handleListMailboxes(imap: Imap): Promise<any> {
  try {
    const mailboxes = await listMailboxesUtil(imap)
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              mailboxes: mailboxes.map((m) => ({
                name: m.name,
                flags: m.flags,
                children: m.children,
                attribs: m.attribs,
              })),
              total: mailboxes.length,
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
