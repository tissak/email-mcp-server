import { Tool } from '@modelcontextprotocol/sdk/types.js'
import { Transporter } from 'nodemailer'
import { SendEmailOptions, SmtpMcpError, ERROR_CODES } from '../../types/index.js'
import { sendEmail as sendEmailUtil, normalizeEmails } from '../utils.js'

export interface SendEmailArgs {
  to: string | string[]
  cc?: string | string[]
  bcc?: string | string[]
  subject: string
  text?: string
  html?: string
}

export const sendEmailTool: Tool = {
  name: 'send_email',
  description: 'Send an email via SMTP. Supports plain text and HTML bodies.',
  inputSchema: {
    type: 'object',
    properties: {
      to: {
        type: 'string',
        description: 'Recipient email address or comma-separated list of addresses (e.g., "user@example.com" or "user1@example.com, user2@example.com")',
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

export async function handleSendEmail(
  transporter: Transporter,
  senderEmail: string,
  args: SendEmailArgs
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

    if (!args.text && !args.html) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: At least one of text or html body is required',
          },
        ],
        isError: true,
      }
    }

    const sendOptions: SendEmailOptions = {
      to: toList,
      cc: ccList.length > 0 ? ccList : undefined,
      bcc: bccList.length > 0 ? bccList : undefined,
      subject: args.subject,
      text: args.text,
      html: args.html,
    }

    const result = await sendEmailUtil(transporter, senderEmail, sendOptions)

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: true,
              messageId: result.messageId,
              to: result.recipients,
              timestamp: result.timestamp,
              message: 'Email sent successfully',
            },
            null,
            2
          ),
        },
      ],
    }
  } catch (err) {
    if (err instanceof SmtpMcpError) {
      return {
        content: [
          {
            type: 'text',
            text: `Error (${err.code}): ${err.message}`,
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
