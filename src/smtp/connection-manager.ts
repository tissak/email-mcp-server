import nodemailer, { Transporter } from 'nodemailer'
import { SmtpConfig, SmtpMcpError, ERROR_CODES } from '../types/index.js'

export class SmtpConnectionManager {
  private config: SmtpConfig
  private transporter: Transporter | null = null
  private isConnected = false

  constructor(config: SmtpConfig) {
    this.config = config
  }

  isReadOnly(): boolean {
    return this.config.readOnly || false
  }

  async connect(): Promise<void> {
    try {
      this.transporter = nodemailer.createTransport({
        host: this.config.host,
        port: this.config.port,
        secure: this.config.secure, // true for 465, false for other ports
        auth: {
          user: this.config.user,
          pass: this.config.password,
        },
        tls: {
          rejectUnauthorized: this.config.tlsOptions?.rejectUnauthorized ?? true,
        },
      })

      // Verify connection
      await this.transporter.verify()
      this.isConnected = true
    } catch (err) {
      this.isConnected = false
      throw new SmtpMcpError(
        `SMTP connection error: ${err instanceof Error ? err.message : String(err)}`,
        ERROR_CODES.CONNECTION_FAILED,
        { originalError: err }
      )
    }
  }

  async disconnect(): Promise<void> {
    if (this.transporter) {
      this.transporter.close()
      this.transporter = null
      this.isConnected = false
    }
  }

  getTransporter(): Transporter {
    if (!this.transporter || !this.isConnected) {
      throw new SmtpMcpError(
        'SMTP connection not established. Call connect() first.',
        ERROR_CODES.CONNECTION_FAILED
      )
    }
    return this.transporter
  }

  isReady(): boolean {
    return this.isConnected && this.transporter !== null
  }

  getSenderEmail(): string {
    return this.config.user
  }
}
