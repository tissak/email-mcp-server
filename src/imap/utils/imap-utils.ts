import Imap from 'imap'
import { ImapMcpError, ERROR_CODES, Mailbox } from '../../types/index.js'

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

      const formatBoxes = (boxes: any, parent = 0, depth = 0): Mailbox[] => {
        const result: Mailbox[] = []
        for (const [name, box] of Object.entries(boxes)) {
          const boxName = typeof name === 'string' ? name : String(name)
          const boxData = box as any

          result.push({
            name: boxName,
            flags: boxData.flags || [],
            delim: boxData.delim || '/',
            children: boxData.children ? Object.keys(boxData.children).length : 0,
            parent,
            attribs: Array.isArray(boxData.attribs) ? boxData.attribs : [],
          })

          // Recursively add children
          if (boxData.children && typeof boxData.children === 'object') {
            const childBoxes = formatBoxes(boxData.children, result.length - 1, depth + 1)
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
  targetMailbox: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    imap.copy(uid, targetMailbox, (err: Error | null) => {
      if (err) {
        reject(
          new ImapMcpError(
            `Failed to copy email: ${err.message}`,
            ERROR_CODES.MARK_FAILED,
            { uid, sourceMailbox, targetMailbox, originalError: err.message }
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
