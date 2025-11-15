import Imap from 'imap'
import { simpleParser } from 'mailparser'
import { EmailMessage, Attachment, EmailAddress, ImapMcpError, ERROR_CODES } from '../../types/index.js'

export async function parseEmail(imap: Imap, uid: number): Promise<Partial<EmailMessage>> {
  return new Promise((resolve, reject) => {
    const f = imap.fetch(uid, { bodies: '' })

    let fullEmail: Partial<EmailMessage> = {
      uid,
      attachments: [],
      flags: [],
    }

    let messageProcessed = false

    f.on('message', (msg: any) => {
      msg.on('attributes', (attrs: any) => {
        fullEmail.flags = attrs.flags || []
      })

      // Collect the email data into a buffer
      let emailData = Buffer.alloc(0)

      msg.on('body', (stream: any) => {
        stream.on('data', (chunk: Buffer) => {
          emailData = Buffer.concat([emailData, chunk])
        })

        stream.on('end', () => {
          // Parse the collected email data
          if (!messageProcessed) {
            messageProcessed = true

            simpleParser(emailData, async (err: Error | null, parsed: any) => {
              if (err) {
                reject(
                  new ImapMcpError(
                    `Failed to parse email: ${err.message}`,
                    ERROR_CODES.FETCH_FAILED,
                    { uid, originalError: err.message }
                  )
                )
                return
              }

              try {
                // Extract basic info
                fullEmail.subject = parsed.subject || '(no subject)'
                fullEmail.date = parsed.date ? parsed.date.toISOString() : new Date().toISOString()
                fullEmail.messageId = parsed.messageId || ''

                // Parse from addresses
                if (parsed.from) {
                  fullEmail.from = (parsed.from.value || []).map((addr: any) => ({
                    name: addr.name || '',
                    address: addr.address || '',
                  }))
                } else {
                  fullEmail.from = []
                }

                // Parse to addresses
                if (parsed.to) {
                  fullEmail.to = (parsed.to.value || []).map((addr: any) => ({
                    name: addr.name || '',
                    address: addr.address || '',
                  }))
                } else {
                  fullEmail.to = []
                }

                // Extract body
                fullEmail.body = {
                  text: parsed.text || '',
                  html: parsed.html || '',
                }

                // Extract attachments metadata
                fullEmail.attachments = []
                if (parsed.attachments && Array.isArray(parsed.attachments)) {
                  fullEmail.attachments = parsed.attachments.map((att: any) => ({
                    filename: att.filename || 'attachment',
                    contentType: att.contentType || 'application/octet-stream',
                    size: att.size || 0,
                    contentId: att.contentId,
                  }))
                }

                resolve(fullEmail)
              } catch (err) {
                reject(
                  new ImapMcpError(
                    `Failed to extract email data: ${err instanceof Error ? err.message : String(err)}`,
                    ERROR_CODES.FETCH_FAILED,
                    { uid }
                  )
                )
              }
            })
          }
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
  })
}
