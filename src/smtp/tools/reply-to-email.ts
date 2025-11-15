import { Tool } from '@modelcontextprotocol/sdk/types.js'
import { Transporter } from 'nodemailer'
import { ReplyOptions, SmtpMcpError, ERROR_CODES, EmailMessage } from '../../types/index.js'
import { generateReplySubject, formatReplyBody, validateReplyOptions } from '../utils.js'

export interface ReplyToEmailArgs {
  messageId: string // ID of the email to reply to (from fetch_email)
  subject?: string // Subject (auto-generated if not provided)
  text?: string // Reply body (plain text)
  html?: string // Reply body (HTML)
  replyAll?: boolean // Reply to all recipients
  originalMessage?: Partial<EmailMessage> // The original message details
}

export const replyToEmailTool: Tool = {
  name: 'reply_to_email',
  description: 'Send a reply to an existing email. You must provide the original message details from fetch_email.',
  inputSchema: {
    type: 'object',
    properties: {
      messageId: {
        type: 'string',
        description: 'The messageId of the email to reply to (from fetch_email result)',
      },
      subject: {
        type: 'string',
        description: 'Reply subject line (auto-generates "Re: [original subject]" if not provided)',
      },
      text: {
        type: 'string',
        description: 'Plain text reply body',
      },
      html: {
        type: 'string',
        description: 'HTML reply body',
      },
      replyAll: {
        type: 'boolean',
        description: 'Whether to reply to all recipients (default: false, reply only to sender)',
      },
      originalMessage: {
        type: 'object',
        description: 'The original message details (use output from fetch_email)',
        properties: {
          from: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                address: { type: 'string' },
                name: { type: 'string' },
              },
            },
          },
          to: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                address: { type: 'string' },
                name: { type: 'string' },
              },
            },
          },
          subject: { type: 'string' },
          date: { type: 'string' },
          body: {
            type: 'object',
            properties: {
              text: { type: 'string' },
              html: { type: 'string' },
            },
          },
        },
      },
    },
    required: ['messageId', 'originalMessage'],
  },
}

export async function handleReplyToEmail(
  transporter: Transporter,
  senderEmail: string,
  args: ReplyToEmailArgs
): Promise<any> {
  try {
    if (!args.messageId || args.messageId.trim().length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: messageId is required',
          },
        ],
        isError: true,
      }
    }

    if (!args.originalMessage) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: originalMessage is required (use the output from fetch_email)',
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

    const originalMessage = args.originalMessage as Partial<EmailMessage>

    // Determine recipients
    let replyTo: string[] = []
    let replyToList: string[] = []

    if (args.replyAll) {
      // Reply to all: sender + all other recipients
      if (originalMessage.from?.[0]) {
        replyTo.push(originalMessage.from[0].address)
      }
      if (originalMessage.to) {
        replyToList = originalMessage.to.map((addr) => addr.address).filter((a) => a !== senderEmail)
      }
    } else {
      // Reply only to sender
      if (originalMessage.from?.[0]) {
        replyTo.push(originalMessage.from[0].address)
      }
    }

    if (replyTo.length === 0 && replyToList.length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: 'Error: No recipients found in original message',
          },
        ],
        isError: true,
      }
    }

    // Generate subject
    const subject =
      args.subject || generateReplySubject(originalMessage.subject || '(no subject)')

    // Format body with quoted text
    const bodyText = args.text
      ? formatReplyBody(originalMessage, args.text, false)
      : undefined

    const bodyHtml = args.html ? formatReplyBody(originalMessage, args.html, true) : undefined

    // Send the reply
    const info = await transporter.sendMail({
      from: senderEmail,
      to: replyTo.concat(replyToList).join(', '),
      subject,
      text: bodyText,
      html: bodyHtml,
      inReplyTo: args.messageId,
      references: [args.messageId],
    })

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: true,
              messageId: info.messageId || '',
              replyTo: replyTo.concat(replyToList),
              subject,
              replyAll: args.replyAll || false,
              timestamp: new Date().toISOString(),
              message: 'Reply sent successfully',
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
