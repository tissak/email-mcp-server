import Imap from 'imap'
import { ImapMcpError, ERROR_CODES, Mailbox } from '../../types/index.js'

/**
 * Sanitize user input for use in IMAP search criteria
 * Escapes quotes and backslashes to prevent IMAP injection
 */
export function sanitizeImapString(input: string): string {
  // Escape backslashes first, then quotes
  return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/**
 * Quote a mailbox name if it contains special characters or spaces
 * IMAP RFC3501: mailbox names with special chars must be quoted or use atom syntax
 */
export function quoteMailboxName(mailbox: string): string {
  // RFC3501 special characters and atom constraints
  const needsQuoting =
    /[\s"\\]/.test(mailbox) || // spaces, quotes, backslashes
    mailbox.includes('*') ||
    mailbox.includes('%') ||
    mailbox.includes('[') ||
    mailbox.includes(']') ||
    mailbox.includes('{') ||
    mailbox.includes('}') ||
    mailbox.includes('(') ||
    mailbox.includes(')')

  if (needsQuoting) {
    // Escape any quotes and backslashes in the name
    const escaped = mailbox.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    return `"${escaped}"`
  }

  return mailbox
}

/**
 * Normalize mailbox path to use the correct server delimiter
 * Handles both forward slashes and dots, converts to the server's preferred delimiter
 * @param mailboxPath The mailbox path (e.g., "Archive/Old" or "Archive.Old")
 * @param delimiter The server's mailbox delimiter (cached from connection)
 *                  Note: Some servers may return undefined; '/' is used as default
 */
export function normalizeMailboxPath(mailboxPath: string, delimiter: string | undefined): string {
  // Ensure delimiter is a string, defaulting to '/' if undefined
  const effectiveDelimiter = (delimiter && typeof delimiter === 'string') ? delimiter : '/'

  // If the mailbox path uses a different delimiter, convert it
  // Support both / and . as common delimiters
  let normalizedPath = mailboxPath
  if (effectiveDelimiter === '/') {
    normalizedPath = mailboxPath.replace(/\./g, '/')
  } else if (effectiveDelimiter === '.') {
    normalizedPath = mailboxPath.replace(/\//g, '.')
  }

  // Split by delimiter and quote each segment if needed
  const segments = normalizedPath.split(effectiveDelimiter)
  const quotedSegments = segments.map(quoteMailboxName)

  return quotedSegments.join(effectiveDelimiter)
}

export async function listMailboxes(imap: Imap): Promise<Mailbox[]> {
  return new Promise((resolve, reject) => {
    imap.getBoxes((err: Error | null, boxes?: any) => {
      if (err) {
        reject(
          new ImapMcpError(
            `Failed to list mailboxes: ${err.message}`,
            ERROR_CODES.SEARCH_FAILED,
            { originalError: err.message }
          )
        )
        return
      }

      const formatBoxes = (
        boxes: any,
        parent = 0,
        depth = 0,
        parentPath = ''
      ): Mailbox[] => {
        const result: Mailbox[] = []
        for (const [name, box] of Object.entries(boxes)) {
          const boxName = typeof name === 'string' ? name : String(name)
          const boxData = box as any

          // Note: boxData.delim may be undefined for some IMAP servers (e.g., Proton Bridge)
          // In such cases, we default to '/' per RFC3501
          const delimiter =
            (boxData.delim && typeof boxData.delim === 'string')
              ? boxData.delim
              : '/'

          // Build the full path for this mailbox
          const fullPath = parentPath ? `${parentPath}${delimiter}${boxName}` : boxName

          result.push({
            name: boxName,
            flags: boxData.flags || [],
            delim: delimiter,
            children: boxData.children ? Object.keys(boxData.children).length : 0,
            parent,
            attribs: Array.isArray(boxData.attribs) ? boxData.attribs : [],
            fullPath,
          })

          // Recursively add children
          if (boxData.children && typeof boxData.children === 'object') {
            const childBoxes = formatBoxes(
              boxData.children,
              result.length - 1,
              depth + 1,
              fullPath
            )
            result.push(...childBoxes)
          }
        }
        return result
      }

      const formattedBoxes = formatBoxes(boxes)
      resolve(formattedBoxes)
    })
  })
}

/**
 * Check if a mailbox exists on the server
 * Checks both the simple name (e.g., "LinkedIn") and the full path (e.g., "Folders/Social Media/LinkedIn")
 * Returns true if mailbox exists, false otherwise
 */
export async function mailboxExists(imap: Imap, mailboxName: string): Promise<boolean> {
  try {
    const mailboxes = await listMailboxes(imap)
    return mailboxes.some(
      (box) => box.name === mailboxName || box.fullPath === mailboxName
    )
  } catch {
    // If we can't list mailboxes, assume it might exist
    return true
  }
}

export async function selectMailbox(imap: Imap, mailbox: string, readOnly = true): Promise<void> {
  return new Promise((resolve, reject) => {
    imap.openBox(mailbox, readOnly, (err: Error | null) => {
      if (err) {
        reject(
          new ImapMcpError(
            `Failed to select mailbox: ${err.message}`,
            ERROR_CODES.MAILBOX_NOT_FOUND,
            { mailbox, originalError: err.message }
          )
        )
        return
      }
      resolve()
    })
  })
}

export async function searchEmails(
  imap: Imap,
  criteria: string[] = ['ALL']
): Promise<number[]> {
  return new Promise((resolve, reject) => {
    imap.search(criteria, (err: Error | null, results?: number[]) => {
      if (err) {
        reject(
          new ImapMcpError(
            `Search failed: ${err.message}`,
            ERROR_CODES.SEARCH_FAILED,
            { originalError: err.message }
          )
        )
        return
      }
      resolve(results || [])
    })
  })
}

export async function fetchEmail(
  imap: Imap,
  uid: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const f = imap.fetch(uid, { bodies: '' })

    let emailData = ''

    f.on('message', (msg: any) => {
      msg.on('body', (stream: any) => {
        stream.on('data', (chunk: Buffer) => {
          emailData += chunk.toString()
        })
      })
    })

    f.on('error', (err: Error) => {
      reject(
        new ImapMcpError(
          `Failed to fetch email: ${err.message}`,
          ERROR_CODES.FETCH_FAILED,
          { uid, originalError: err.message }
        )
      )
    })

    f.on('end', () => {
      resolve(emailData)
    })
  })
}

export async function setEmailFlags(
  imap: Imap,
  uid: number,
  flags: string[],
  mode: '+' | '-' | '' = '+'
): Promise<void> {
  return new Promise((resolve, reject) => {
    const flagString = mode + flags.join(' ')
    imap.setFlags(uid, flagString, (err: Error | null) => {
      if (err) {
        reject(
          new ImapMcpError(
            `Failed to set email flags: ${err.message}`,
            ERROR_CODES.MARK_FAILED,
            { uid, flags, originalError: err.message }
          )
        )
        return
      }
      resolve()
    })
  })
}

export async function moveEmail(
  imap: Imap,
  uid: number,
  sourceMailbox: string,
  targetMailbox: string,
  delimiter: string
): Promise<void> {
  // Normalize the target mailbox path to use correct delimiter and quoting
  const normalizedTarget = normalizeMailboxPath(targetMailbox, delimiter)

  return new Promise((resolve, reject) => {
    imap.copy(uid, normalizedTarget, (err: Error | null) => {
      if (err) {
        reject(
          new ImapMcpError(
            `Failed to copy email to mailbox "${targetMailbox}": ${err.message}`,
            ERROR_CODES.MARK_FAILED,
            {
              uid,
              sourceMailbox,
              targetMailbox,
              normalizedTarget,
              originalError: err.message,
            }
          )
        )
        return
      }

      // After copying, mark as deleted in source
      imap.setFlags(uid, '\\Deleted', (err: Error | null) => {
        if (err) {
          reject(
            new ImapMcpError(
              `Failed to mark email for deletion: ${err.message}`,
              ERROR_CODES.MARK_FAILED,
              { uid, sourceMailbox, originalError: err.message }
            )
          )
          return
        }

        // Expunge to finalize deletion
        imap.expunge((err: Error | null) => {
          if (err) {
            reject(
              new ImapMcpError(
                `Failed to expunge mailbox: ${err.message}`,
                ERROR_CODES.MARK_FAILED,
                { sourceMailbox, originalError: err.message }
              )
            )
            return
          }
          resolve()
        })
      })
    })
  })
}

export async function deleteEmail(
  imap: Imap,
  uid: number,
  mailbox: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    // Mark email as deleted
    imap.setFlags(uid, '\\Deleted', (err: Error | null) => {
      if (err) {
        reject(
          new ImapMcpError(
            `Failed to mark email for deletion: ${err.message}`,
            ERROR_CODES.MARK_FAILED,
            { uid, mailbox, originalError: err.message }
          )
        )
        return
      }

      // Expunge to finalize deletion
      imap.expunge((err: Error | null) => {
        if (err) {
          reject(
            new ImapMcpError(
              `Failed to expunge mailbox: ${err.message}`,
              ERROR_CODES.MARK_FAILED,
              { mailbox, originalError: err.message }
            )
          )
          return
        }
         resolve()
       })
     })
   })
}

export async function createMailbox(
  imap: Imap,
  mailboxPath: string,
  delimiter: string
): Promise<void> {
  // Normalize the mailbox path to use the correct server delimiter
  // Note: Do NOT quote the path - imap.addBox() handles encoding internally
  let normalizedPath = mailboxPath
  if (delimiter === '/') {
    normalizedPath = mailboxPath.replace(/\./g, '/')
  } else if (delimiter === '.') {
    normalizedPath = mailboxPath.replace(/\//g, '.')
  }

  return new Promise((resolve, reject) => {
    imap.addBox(normalizedPath, (err: Error | null) => {
      if (err) {
        // Provide detailed error information for debugging
        const errorDetails = {
          mailboxPath,
          normalizedPath,
          delimiter,
          originalError: err.message,
          hint: 'Check if: 1) Account has folder creation permissions, 2) Parent folder exists (for subfolders), 3) Folder name is valid for the IMAP server',
        }
        
        reject(
          new ImapMcpError(
            `Failed to create mailbox "${mailboxPath}": ${err.message}. Server may not allow folder creation or the folder may already exist.`,
            ERROR_CODES.MARK_FAILED,
            errorDetails
          )
        )
        return
      }
      resolve()
    })
  })
}
