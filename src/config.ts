import { ImapConfig, SmtpConfig } from './types/index.js'
import 'dotenv/config.js'

export interface ServerConfig {
  rateLimitMax: number
  rateLimitWindowMs: number
}

export function loadConfig(): ImapConfig {
  const config: ImapConfig = {
    host: process.env.IMAP_HOST || '',
    port: parseInt(process.env.IMAP_PORT || '993', 10),
    user: process.env.IMAP_USER || '',
    password: process.env.IMAP_PASS || '',
    tls: process.env.IMAP_TLS !== 'false',
    readOnly: process.env.IMAP_READ_ONLY === 'true',
    starttls: process.env.IMAP_STARTTLS === 'true',
  }

  // Validate required fields
  if (!config.host || !config.user || !config.password) {
    throw new Error(
      'Missing required IMAP configuration. Please set IMAP_HOST, IMAP_USER, and IMAP_PASS environment variables.'
    )
  }

  return config
}

export function loadServerConfig(): ServerConfig {
  return {
    rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  }
}

export function loadSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST
  const user = process.env.SMTP_USER
  const password = process.env.SMTP_PASS

  // If no SMTP config is provided, try to use IMAP credentials as fallback
  if (!host || !user || !password) {
    const imapHost = process.env.IMAP_HOST
    const imapUser = process.env.IMAP_USER
    const imapPass = process.env.IMAP_PASS

    if (!imapHost || !imapUser || !imapPass) {
      // No configuration available at all
      return null
    }

    // Use IMAP credentials for SMTP (common for many providers like Gmail)
    return {
      host: imapHost,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      user: imapUser,
      password: imapPass,
      secure: process.env.SMTP_SECURE !== 'false', // Default to secure
      tls: process.env.SMTP_TLS !== 'false',
      readOnly: process.env.SMTP_READ_ONLY === 'true',
    }
  }

  const config: SmtpConfig = {
    host,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user,
    password,
    secure: process.env.SMTP_SECURE !== 'false',
    tls: process.env.SMTP_TLS !== 'false',
    readOnly: process.env.SMTP_READ_ONLY === 'true',
  }

  return config
}
