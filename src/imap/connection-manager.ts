import Imap from 'imap'
import { ImapConfig, ImapMcpError, ERROR_CODES } from '../types/index.js'

export class ImapConnectionManager {
  private config: ImapConfig
  private imap: Imap | null = null
  private isConnected = false

  constructor(config: ImapConfig) {
    this.config = config
  }

  isReadOnly(): boolean {
    return this.config.readOnly || false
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

        this.imap.once('ready', () => {
          this.isConnected = true
          resolve()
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
