import Imap from 'imap'
import { ImapConfig, ImapMcpError, ERROR_CODES } from '../types/index.js'

export class ImapConnectionManager {
  private config: ImapConfig
  private imap: Imap | null = null
  private isConnected = false
  private cachedDelimiter: string | null = null

  constructor(config: ImapConfig) {
    this.config = config
  }

  isReadOnly(): boolean {
    return this.config.readOnly || false
  }

  /**
   * Get the cached server delimiter
   * Must call connect() first to initialize the delimiter
   */
  getDelimiter(): string {
    if (!this.cachedDelimiter) {
      throw new ImapMcpError(
        'Delimiter not initialized. Call connect() first.',
        ERROR_CODES.CONNECTION_FAILED
      )
    }
    return this.cachedDelimiter
  }

  /**
   * Query and cache the server's mailbox delimiter
   * Called during connection initialization
   * 
   * Note: Some IMAP servers (e.g., Proton Bridge) may return undefined for delim.
   * In this case, we default to '/' as per RFC3501.
   */
  private async initializeDelimiter(): Promise<void> {
    if (!this.imap) {
      throw new ImapMcpError(
        'IMAP connection not established',
        ERROR_CODES.CONNECTION_FAILED
      )
    }

    return new Promise((resolve, reject) => {
      this.imap!.getBoxes((err: Error | null, boxes?: any) => {
        if (err || !boxes) {
          // Default to forward slash if we can't determine the delimiter
          this.cachedDelimiter = '/'
          resolve()
          return
        }

        // Extract delimiter from the first mailbox we find
        // The delimiter may be undefined, in which case we use '/' as default
        const findDelimiter = (boxes: any): string | null => {
          for (const [_, box] of Object.entries(boxes)) {
            const boxData = box as any
            // Check for a valid delimiter (non-null, non-undefined)
            if (boxData.delim && typeof boxData.delim === 'string') {
              return boxData.delim
            }
            // Recursively search children
            if (boxData.children && typeof boxData.children === 'object') {
              const childDelim = findDelimiter(boxData.children)
              if (childDelim) return childDelim
            }
          }
          return null
        }

        // Always fallback to '/' if delimiter is not found or is undefined
        this.cachedDelimiter = findDelimiter(boxes) || '/'
        resolve()
      })
    })
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const imapConfig: any = {
          user: this.config.user,
          password: this.config.password,
          host: this.config.host,
          port: this.config.port,
          tls: this.config.tls,
          keepalive: {
            interval: 10000,
            idleInterval: 100000,
          },
        }

        // For STARTTLS mode (port 1143, 143, or explicit flag), provide tlsOptions
        // This ensures proper STARTTLS negotiation
        if (this.config.starttls || (this.config.port !== 993 && this.config.tls)) {
          imapConfig.tlsOptions = this.config.tlsOptions || { rejectUnauthorized: true }
        } else if (this.config.tlsOptions) {
          // For implicit TLS (port 993), also include tlsOptions if provided
          imapConfig.tlsOptions = this.config.tlsOptions
        }

        this.imap = new Imap(imapConfig)

        this.imap.once('ready', async () => {
          try {
            // Initialize and cache the delimiter on connection
            await this.initializeDelimiter()
            this.isConnected = true
            resolve()
          } catch (err) {
            reject(
              new ImapMcpError(
                `Failed to initialize delimiter: ${err instanceof Error ? err.message : String(err)}`,
                ERROR_CODES.CONNECTION_FAILED,
                { originalError: err }
              )
            )
          }
        })

        this.imap.once('error', (err: Error) => {
          this.isConnected = false
          reject(
            new ImapMcpError(
              `IMAP connection error: ${err.message}`,
              ERROR_CODES.CONNECTION_FAILED,
              { originalError: err.message }
            )
          )
        })

        this.imap.once('end', () => {
          this.isConnected = false
        })

        this.imap.connect()
      } catch (err) {
        reject(
          new ImapMcpError(
            `Connection setup failed: ${err instanceof Error ? err.message : String(err)}`,
            ERROR_CODES.CONNECTION_FAILED,
            { originalError: err }
          )
        )
      }
    })
  }

  async disconnect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.imap) {
        resolve()
        return
      }

      this.imap.end()
      this.imap.destroy()
      this.imap = null
      this.isConnected = false
      resolve()
    })
  }

  getConnection(): Imap {
    if (!this.imap || !this.isConnected) {
      throw new ImapMcpError(
        'IMAP connection not established. Call connect() first.',
        ERROR_CODES.CONNECTION_FAILED
      )
    }
    return this.imap
  }

  isReady(): boolean {
    return this.isConnected && this.imap !== null
  }
}
