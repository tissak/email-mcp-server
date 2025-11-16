import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { ImapConnectionManager } from './imap/connection-manager.js'
import { SmtpConnectionManager } from './smtp/connection-manager.js'
import { loadConfig, loadSmtpConfig, loadServerConfig } from './config.js'
import { RateLimiter } from './rate-limiter.js'
import { listMailboxesTool, handleListMailboxes } from './imap/tools/list-mailboxes.js'
import { searchEmailsTool, handleSearchEmails, SearchEmailsArgs } from './imap/tools/search-emails.js'
import { fetchEmailTool, handleFetchEmail, FetchEmailArgs } from './imap/tools/fetch-email.js'
import { markEmailTool, handleMarkEmail, MarkEmailArgs } from './imap/tools/mark-email.js'
import { moveEmailTool, handleMoveEmail, MoveEmailArgs } from './imap/tools/move-email.js'
import { deleteEmailTool, handleDeleteEmail, DeleteEmailArgs } from './imap/tools/delete-email.js'
import { createFolderTool, handleCreateFolder, CreateFolderArgs } from './imap/tools/create-folder.js'
import { sendEmailTool, handleSendEmail, SendEmailArgs } from './smtp/tools/send-email.js'
import { createDraftTool, handleCreateDraft, CreateDraftArgs } from './smtp/tools/create-draft.js'
import { replyToEmailTool, handleReplyToEmail, ReplyToEmailArgs } from './smtp/tools/reply-to-email.js'
import { ImapMcpError, SmtpMcpError } from './types/index.js'
import { logger } from './logger.js'

export class ImapMcpServer {
  private server: Server
  private imapConnectionManager: ImapConnectionManager
  private smtpConnectionManager: SmtpConnectionManager | null
  private rateLimiter: RateLimiter

  constructor() {
    this.server = new Server(
      {
        name: 'imap-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    )

    const imapConfig = loadConfig()
    this.imapConnectionManager = new ImapConnectionManager(imapConfig)

    const smtpConfig = loadSmtpConfig()
    this.smtpConnectionManager = smtpConfig ? new SmtpConnectionManager(smtpConfig) : null

    const serverConfig = loadServerConfig()
    this.rateLimiter = new RateLimiter(
      serverConfig.rateLimitMax,
      serverConfig.rateLimitWindowMs
    )

    this.setupTools()
    this.setupRequestHandlers()
  }

  private setupTools(): void {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const tools = [
        listMailboxesTool,
        searchEmailsTool,
        fetchEmailTool,
        markEmailTool,
        moveEmailTool,
        deleteEmailTool,
        createFolderTool,
      ]

      // Add SMTP tools if SMTP is configured
      if (this.smtpConnectionManager) {
        tools.push(sendEmailTool, createDraftTool, replyToEmailTool)
      }

      return { tools }
    })
  }

  private setupRequestHandlers(): void {
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params

      // CHECK RATE LIMIT FIRST
      if (!this.rateLimiter.check()) {
        const stats = this.rateLimiter.getStats()
        logger.warn(`Rate limit exceeded for tool: ${name}`, stats)
        
        return {
          content: [
            {
              type: 'text',
              text: `Rate limit exceeded. You have made ${stats.used} requests in the last minute. Maximum allowed: ${stats.limit}. Please wait a moment and try again.`,
            },
          ],
          isError: true,
        }
      }

      try {
        // Determine if this is an IMAP or SMTP operation
         const imapOperations = [
           'list_mailboxes',
           'search_emails',
           'fetch_email',
           'mark_email',
           'move_email',
           'delete_email',
           'create_folder',
           'create_draft',
         ]
         const smtpOperations = ['send_email', 'reply_to_email']

        // Handle IMAP operations
        if (imapOperations.includes(name)) {
          // Ensure IMAP connection is ready
          if (!this.imapConnectionManager.isReady()) {
            await this.imapConnectionManager.connect()
          }

          const imap = this.imapConnectionManager.getConnection()

           // Check for read-only mode restrictions on IMAP write operations
           if (this.imapConnectionManager.isReadOnly()) {
             const writeOperations = ['mark_email', 'move_email', 'delete_email', 'create_folder', 'create_draft']
             if (writeOperations.includes(name)) {
               return {
                 content: [
                   {
                     type: 'text',
                     text: `Server is in read-only mode. The "${name}" operation is not permitted. Set IMAP_READ_ONLY=false to enable write operations.`,
                   },
                 ],
                 isError: true,
               }
             }
           }

          switch (name) {
            case 'list_mailboxes':
              return await handleListMailboxes(imap)

            case 'search_emails':
              return await handleSearchEmails(args as unknown as SearchEmailsArgs, imap)

            case 'fetch_email':
              return await handleFetchEmail(args as unknown as FetchEmailArgs, imap)

            case 'mark_email':
              return await handleMarkEmail(args as unknown as MarkEmailArgs, imap)

            case 'move_email':
              return await handleMoveEmail(args as unknown as MoveEmailArgs, imap, this.imapConnectionManager)

            case 'delete_email':
              return await handleDeleteEmail(args as unknown as DeleteEmailArgs, imap, this.imapConnectionManager)

            case 'create_folder':
              return await handleCreateFolder(args as unknown as CreateFolderArgs, imap, this.imapConnectionManager)

            case 'create_draft':
              return await handleCreateDraft(imap, this.smtpConnectionManager?.getSenderEmail() || '', args as unknown as CreateDraftArgs)

            default:
              break
          }
        }

        // Handle SMTP operations
        if (smtpOperations.includes(name)) {
          if (!this.smtpConnectionManager) {
            return {
              content: [
                {
                  type: 'text',
                  text: `SMTP is not configured. The "${name}" operation requires SMTP configuration (SMTP_HOST, SMTP_USER, SMTP_PASS).`,
                },
              ],
              isError: true,
            }
          }

          // Ensure SMTP connection is ready
          if (!this.smtpConnectionManager.isReady()) {
            await this.smtpConnectionManager.connect()
          }

          // Check for read-only mode restrictions on SMTP write operations
          if (this.smtpConnectionManager.isReadOnly()) {
            const writeOperations = ['send_email', 'reply_to_email']
            if (writeOperations.includes(name)) {
              return {
                content: [
                  {
                    type: 'text',
                    text: `SMTP is in read-only mode. The "${name}" operation is not permitted. Set SMTP_READ_ONLY=false to enable sending operations.`,
                  },
                ],
                isError: true,
              }
            }
          }

          const transporter = this.smtpConnectionManager.getTransporter()
          const senderEmail = this.smtpConnectionManager.getSenderEmail()

          switch (name) {
            case 'send_email':
              return await handleSendEmail(transporter, senderEmail, args as unknown as SendEmailArgs)

            case 'reply_to_email':
              return await handleReplyToEmail(transporter, senderEmail, args as unknown as ReplyToEmailArgs)

            default:
              break
          }
        }

        return {
          content: [
            {
              type: 'text',
              text: `Unknown tool: ${name}`,
            },
          ],
          isError: true,
        }
      } catch (err) {
        const errorMessage =
          err instanceof ImapMcpError
            ? `${err.code}: ${err.message}`
            : err instanceof SmtpMcpError
              ? `${err.code}: ${err.message}`
              : `Unexpected error: ${err instanceof Error ? err.message : String(err)}`

        return {
          content: [
            {
              type: 'text',
              text: errorMessage,
            },
          ],
          isError: true,
        }
      }
    })
  }

  async start(): Promise<void> {
    const transport = new StdioServerTransport()
    await this.server.connect(transport)

    // Graceful shutdown
    process.on('SIGINT', async () => {
      logger.info('Shutting down server...')
      await this.imapConnectionManager.disconnect()
      if (this.smtpConnectionManager) {
        await this.smtpConnectionManager.disconnect()
      }
      process.exit(0)
    })

    logger.info('IMAP MCP Server running on stdio')
  }
}
