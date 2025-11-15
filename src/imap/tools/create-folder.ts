import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { ImapMcpError } from '../../types/index.js'
import { ImapConnectionManager } from '../connection-manager.js'
import { createMailbox } from '../utils/imap-utils.js'

export interface CreateFolderArgs {
  name: string
  parent?: string
}

export const createFolderTool: Tool = {
  name: 'create_folder',
  description:
    'Create a new email folder/mailbox. Folders are created under the "Folders" root by default. Can create subfolders by specifying a parent folder.',
  inputSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Name of the folder to create (e.g., "Archive", "Projects")',
      },
      parent: {
        type: 'string',
        description:
          'Parent folder for creating subfolders (optional, defaults to "Folders"). Example: "Folders/Topics" would create a subfolder under Topics',
      },
    },
    required: ['name'],
  },
}

export async function handleCreateFolder(
  args: CreateFolderArgs,
  imap: Imap,
  connectionManager: ImapConnectionManager
): Promise<any> {
  try {
    const name = args.name?.trim()
    let parent = args.parent?.trim()

    // Default to "Folders" as parent if not specified
    if (!parent) {
      parent = 'Folders'
    }

    console.error(`[create_folder] Starting folder creation: name="${name}", parent="${parent}"`)

    if (!name || name === '') {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: Folder name is required and cannot be empty',
          },
        ],
        isError: true,
      }
    }

    // Get the cached delimiter
    const delimiter = connectionManager.getDelimiter()
    console.error(`[create_folder] Server delimiter: "${delimiter}"`)

    // Construct the full mailbox path
    // Now always includes parent (defaults to "Folders" if not specified)
    const mailboxPath = `${parent}${delimiter}${name}`

    console.error(`[create_folder] Full mailbox path: "${mailboxPath}"`)

    // Create the folder
    await createMailbox(imap, mailboxPath, delimiter)
    console.error(`[create_folder] Successfully created folder: "${mailboxPath}"`)

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              name,
              parent,
              fullPath: mailboxPath,
              success: true,
              message: `Subfolder "${name}" created under "${parent}"`,
            },
            null,
            2
          ),
        },
      ],
    }
  } catch (err) {
    if (err instanceof ImapMcpError) {
      // Include detailed error information for debugging
      const errorInfo = {
        error: err.message,
        code: err.code,
        details: err.details,
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(errorInfo, null, 2),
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
