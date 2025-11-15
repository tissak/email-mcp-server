# IMAP MCP Server - Design Document

## Architecture Overview

### MCP-First Design Philosophy
This server is built **MCP-first** - not an IMAP library wrapped in MCP, but a native MCP server designed from the ground up to expose email capabilities through the Model Context Protocol. Every design decision prioritizes MCP integration patterns over traditional email client architectures.

## Core Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   MCP Client   │◄──►│  IMAP MCP Server │◄──►│   IMAP Server   │
│  (AI Assistant)│    │   (This Project) │    │  (Email Provider)│
└─────────────────┘    └──────────────────┘    └─────────────────┘
                              │
                              ▼
                       ┌─────────────────┐
                       │  Connection     │
                       │  Manager        │
                       └─────────────────┘
```

## Key Technical Decisions

### 1. MCP Server Structure
**Decision**: Use `@modelcontextprotocol/sdk` with explicit tool/resource definitions

**Rationale**: 
- Native MCP integration ensures proper schema validation
- Built-in error handling and capability negotiation
- Standardized tool descriptions for AI discovery

**Implementation**:
```typescript
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

const server = new Server(
  {
    name: 'imap-server',
    version: '1.0.0'
  },
  {
    capabilities: {
      tools: {},
      resources: {}
    }
  }
)
```

### 2. Connection Management Strategy (MVP)
**Decision**: Simple connection with basic retry logic

**Rationale**:
- Keep initial implementation simple
- Focus on core email access functionality
- Easier to debug and validate

**Implementation**:
```typescript
class ImapConnectionManager {
  private connection: Imap | null = null
  
  async getConnection(): Promise<Imap> {
    if (!this.connection || !this.connection.state === 'authenticated') {
      await this.connect()
    }
    return this.connection
  }
}
```

### Connection Management (Future Enhancements)
- Automatic reconnection with exponential backoff
- Connection pooling for multiple operations
- Health monitoring and proactive reconnection

### 3. Tool-First API Design
**Decision**: Expose functionality as MCP tools, not traditional methods

**Rationale**:
- AI assistants discover and use tools naturally
- Each tool has clear input/output schemas
- Aligns with MCP's tool-based interaction model

**Tool Schema Example**:
```typescript
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params
  
  switch (name) {
    case 'search_emails':
      return await handleSearchEmails(args)
    case 'fetch_email':
      return await handleFetchEmail(args)
    // ... other tools
  }
})
```

## Detailed Component Design

### MCP Server Core
```typescript
// src/server.ts
export class ImapMcpServer {
  private server: Server
  private connectionManager: ImapConnectionManager
  
  constructor() {
    this.server = new Server(serverConfig, capabilities)
    this.connectionManager = new ImapConnectionManager()
    this.setupTools()
    this.setupResources()
  }
  
  private setupTools() {
    // Define all MCP tools with schemas
  }
  
  private setupResources() {
    // Define MCP resources for mailbox/email data
  }
}
```

### Connection Manager
```typescript
// src/connection-manager.ts
export class ImapConnectionManager {
  private config: ImapConfig
  private imap: Imap | null = null
  
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.imap = new Imap(this.config)
      
      this.imap.once('ready', () => {
        resolve()
      })
      
      this.imap.once('error', (err) => {
        reject(new ConnectionError(`IMAP connection failed: ${err.message}`))
      })
      
      this.imap.connect()
    })
  }
  
  async disconnect(): Promise<void> {
    if (this.imap) {
      this.imap.end()
      this.imap = null
    }
  }
}
```

### Tool Handlers
```typescript
// src/tools/search-emails.ts
export const searchEmailsTool = {
  name: 'search_emails',
  description: 'Search emails by criteria',
  inputSchema: {
    type: 'object',
    properties: {
      mailbox: { type: 'string', default: 'INBOX' },
      criteria: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          subject: { type: 'string' },
          since: { type: 'string' }, // ISO date
          unread: { type: 'boolean' }
        }
      },
      limit: { type: 'number', default: 50 }
    }
  }
}

export async function handleSearchEmails(
  args: SearchEmailsArgs,
  connection: Imap
): Promise<ToolResult> {
  // Implementation using IMAP search
}
```

### Resource Handlers
```typescript
// src/resources/email.ts
export const emailResource = {
  uri: 'imap://email/{messageId}',
  name: 'Email Content',
  description: 'Full email content including headers and body',
  mimeType: 'message/rfc822'
}

export async function handleEmailResource(
  uri: string,
  connection: Imap
): Promise<ResourceResult> {
  // Implementation to fetch full email
}
```

## Data Models

### Email Structure
```typescript
interface EmailMessage {
  id: string
  uid: number
  messageId: string
  date: string
  from: EmailAddress[]
  to: EmailAddress[]
  subject: string
  body: {
    text: string
    html: string
  }
  attachments: Attachment[]
  flags: string[]
  mailbox: string
}

interface EmailAddress {
  name: string
  address: string
}

interface Attachment {
  filename: string
  contentType: string
  size: number
  contentId?: string
}
```

### Search Criteria
```typescript
interface SearchCriteria {
  from?: string
  to?: string
  subject?: string
  body?: string
  since?: string // ISO date
  before?: string // ISO date
  unread?: boolean
  flagged?: boolean
  mailbox?: string
}
```

## Error Handling Strategy

### MCP-First Error Responses
```typescript
class ImapMcpError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message)
  }
}

// Error codes for different failure modes
const ERROR_CODES = {
  CONNECTION_FAILED: 'CONNECTION_FAILED',
  AUTHENTICATION_FAILED: 'AUTHENTICATION_FAILED',
  MAILBOX_NOT_FOUND: 'MAILBOX_NOT_FOUND',
  MESSAGE_NOT_FOUND: 'MESSAGE_NOT_FOUND',
  SEARCH_FAILED: 'SEARCH_FAILED',
  INVALID_CRITERIA: 'INVALID_CRITERIA'
} as const
```

### Tool Error Responses
```typescript
function createToolError(error: ImapMcpError): ToolResult {
  return {
    content: [
      {
        type: 'text',
        text: `Error: ${error.message}`
      }
    ],
    isError: true,
    _meta: {
      errorCode: error.code,
      details: error.details
    }
  }
}
```

## Configuration Management

### Environment-Based Configuration
```typescript
// src/config.ts
interface ImapConfig {
  host: string
  port: number
  user: string
  password: string
  tls: boolean
  tlsOptions?: {
    rejectUnauthorized?: boolean
  }
}

export function loadConfig(): ImapConfig {
  const config: ImapConfig = {
    host: process.env.IMAP_HOST!,
    port: parseInt(process.env.IMAP_PORT || '993'),
    user: process.env.IMAP_USER!,
    password: process.env.IMAP_PASS!,
    tls: process.env.IMAP_TLS !== 'false'
  }
  
  // Validate required fields
  if (!config.host || !config.user || !config.password) {
    throw new Error('Missing required IMAP configuration')
  }
  
  return config
}
```

## Implementation Phases

### Phase 1: MVP Foundation (Week 1)
1. **Project Setup**: Bun + TypeScript + MCP SDK
2. **Basic Connection**: Simple IMAP connect/disconnect with username/password
3. **Core Tools**: `list_mailboxes`, `fetch_email` (basic)
4. **Basic Error Handling**: Simple error responses

### Phase 2: Core Email Access (Week 2)
1. **Search Implementation**: Basic search criteria (from, subject, unread)
2. **Email Parsing**: Headers and body (attachments metadata only)
3. **Basic Management**: `mark_email` (read/unread only)
4. **Simple Resource Support**: Basic email content access

### Phase 3: Production Ready (Week 3)
1. **Documentation**: Basic setup and usage guide
2. **Testing**: Simple integration tests
3. **Error Handling**: Improved error messages and handling

### Phase 4: Advanced Features (Optional)
1. **Advanced Management**: `move_email`, `delete_email`
2. **Full Resources**: Complete MCP resource implementation
3. **Advanced Features**: OAuth2, connection pooling, rate limiting
4. **Performance**: Caching, pagination, optimization

## Success Metrics

### Technical Metrics
- Connection establishment time < 3 seconds
- Email fetch time < 1 second
- Zero credential exposure in logs
- 99%+ connection reliability

### MCP Integration Metrics
- All tools discoverable via MCP capabilities
- Proper schema validation for all inputs
- Clear error messages for AI understanding
- Consistent response formats

## Development Guidelines

### MCP Best Practices
1. **Tool Naming**: Use snake_case, descriptive names
2. **Schema Validation**: Use Zod for runtime validation
3. **Error Messages**: Human-readable for AI comprehension
4. **Resource URIs**: Follow URI patterns consistently

### IMAP Best Practices
1. **Connection Lifecycle**: Always close connections
2. **UID Handling**: Use UIDs for stable message references
3. **Mailbox Selection**: Always select before operations
4. **Error Recovery**: Implement exponential backoff

### Security Guidelines
1. **No Logging**: Never log credentials or email content
2. **Input Sanitization**: Validate all user inputs
3. **TLS Only**: Require encrypted connections
4. **Rate Limiting**: Prevent abuse of email operations

This design ensures a robust, MCP-native email server that integrates seamlessly with AI assistants while maintaining security and reliability.