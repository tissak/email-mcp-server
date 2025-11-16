export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

class Logger {
  private level: LogLevel

  constructor() {
    const levelStr = process.env.LOG_LEVEL?.toUpperCase() || 'INFO'
    this.level = LogLevel[levelStr as keyof typeof LogLevel] || LogLevel.INFO
  }

  debug(message: string, context?: any): void {
    if (this.level <= LogLevel.DEBUG) {
      console.error(`[DEBUG] ${message}`, context ? JSON.stringify(context) : '')
    }
  }

  info(message: string, context?: any): void {
    if (this.level <= LogLevel.INFO) {
      console.error(`[INFO] ${message}`, context ? JSON.stringify(context) : '')
    }
  }

  warn(message: string, context?: any): void {
    if (this.level <= LogLevel.WARN) {
      console.error(`[WARN] ${message}`, context ? JSON.stringify(context) : '')
    }
  }

  error(message: string, error?: Error | any): void {
    if (this.level <= LogLevel.ERROR) {
      console.error(`[ERROR] ${message}`, error ? error.message || error : '')
    }
  }
}

export const logger = new Logger()