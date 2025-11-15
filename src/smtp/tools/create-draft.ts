import { Tool } from '@modelcontextprotocol/sdk/types.js'
import Imap from 'imap'
import { Transporter } from 'nodemailer'
import { DraftOptions, SmtpMcpError, ERROR_CODES } from '../../types/index.js'

export interface CreateDraftArgs {
  to: string
  cc?: string
  bcc?: string
  subject: string
  text?: string
  html?: string
}

export const createDraftTool: Tool = {
  name: 'create_draft',
  description: 'Create a draft email without sending it. The email is saved to the Drafts folder via IMAP.',
  inputSchema: {
    type: 'object',
    properties: {
      to: {
        type: 'string',
        description: 'Recipient email address or comma-separated list of addresses',
      },
      cc: {
        type: 'string',
        description: 'Carbon copy recipient email addresses (comma-separated)',
      },
      bcc: {
        type: 'string',
        description: 'Blind carbon copy recipient email addresses (comma-separated)',
      },
      subject: {
        type: 'string',
        description: 'Email subject line',
      },
      text: {
        type: 'string',
        description: 'Plain text email body',
      },
      html: {
        type: 'string',
        description: 'HTML email body (will be used instead of text if provided)',
      },
    },
    required: ['to', 'subject'],
  },
}

/**
 * Parse comma-separated email string to array
 */
function parseEmailList(emailStr: string | string[] | undefined): string[] {
  if (!emailStr) return []
  if (Array.isArray(emailStr)) return emailStr
  return emailStr.split(',').map((e) => e.trim()).filter((e) => e.length > 0)
}

/**
 * Format email as RFC 2822 message for IMAP storage
 */
function formatEmailAsRfc2822(
  from: string,
  to: string[],
  cc: string[],
  bcc: string[],
  subject: string,
  text: string | undefined,
  html: string | undefined
): string {
  const lines: string[] = []

  lines.push(`From: ${from}`)
  lines.push(`To: ${to.join(', ')}`)

  if (cc.length > 0) {
    lines.push(`Cc: ${cc.join(', ')}`)
  }

  if (bcc.length > 0) {
    lines.push(`Bcc: ${bcc.join(', ')}`)
  }

  lines.push(`Subject: ${subject}`)
  lines.push(`Date: ${new Date().toUTCString()}`)
  lines.push('MIME-Version: 1.0')

  if (html && !text) {
    lines.push('Content-Type: text/html; charset=utf-8')
    lines.push('Content-Transfer-Encoding: quoted-printable')
    lines.push('')
    lines.push(html)
  } else if (text) {
    lines.push('Content-Type: text/plain; charset=utf-8')
    lines.push('Content-Transfer-Encoding: quoted-printable')
    lines.push('')
    lines.push(text)
  } else {
    lines.push('Content-Type: text/plain; charset=utf-8')
    lines.push('')
    lines.push('(empty draft)')
  }

  return lines.join('\r\n')
}

export async function handleCreateDraft(
  imap: Imap,
  senderEmail: string,
  args: CreateDraftArgs
): Promise<any> {
  try {
    // Parse email lists
    const toList = parseEmailList(args.to)
    const ccList = parseEmailList(args.cc)
    const bccList = parseEmailList(args.bcc)

    if (toList.length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: At least one recipient (to) is required',
          },
        ],
        isError: true,
      }
    }

    if (!args.subject || args.subject.trim().length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: Subject is required',
          },
        ],
        isError: true,
      }
    }

    // Format the email as RFC 2822
    const emailContent = formatEmailAsRfc2822(
      senderEmail,
      toList,
      ccList,
      bccList,
      args.subject,
      args.text,
      args.html
    )

    // Open Drafts folder and append the email
    return new Promise((resolve) => {
      imap.openBox('Drafts', false, (err, box) => {
        if (err) {
          resolve({
            content: [
              {
                type: 'text',
                text: `Error opening Drafts folder: ${err.message}`,
              },
            ],
            isError: true,
          })
          return
        }

        // Append email to Drafts folder with Draft flag
        imap.append(Buffer.from(emailContent), { mailbox: 'Drafts', flags: ['\\Draft'] }, (appendErr) => {
          if (appendErr) {
            resolve({
              content: [
                {
                  type: 'text',
                  text: `Error saving draft: ${appendErr.message}`,
                },
              ],
              isError: true,
            })
            return
          }

          resolve({
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    success: true,
                    to: toList,
                    subject: args.subject,
                    mailbox: 'Drafts',
                    timestamp: new Date().toISOString(),
                    message: 'Draft created successfully',
                  },
                  null,
                  2
                ),
              },
            ],
          })
        })
      })
    })
  } catch (err) {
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
