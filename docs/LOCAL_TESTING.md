# Local IMAP Testing Setup

## Primary Testing Strategy: Python IMAP Test Server

We use a lightweight Python-based IMAP test server that runs natively on all platforms including Apple Silicon Macs. This eliminates Docker ARM emulation issues while providing a clean IMAP interface for development and testing.

## Quick Start

### 1. Start the Test Server
```bash
# Using docker-compose (recommended)
docker-compose up -d

# The server will start on port 143 (plain IMAP)
# Health checks ensure the server is ready before running tests
```

### 2. Configure Environment
```bash
# Copy test environment file
cp .env.test .env

# Or manually set:
export IMAP_HOST=localhost
export IMAP_PORT=143
export IMAP_USER=test@test.local
export IMAP_PASS=testpass
export IMAP_TLS=false
```

### 3. Test Connection
```bash
# Run your MCP server
bun run dev

# Test with MCP client
```

## Test Server Details

### Default Credentials
Multiple test accounts are configured:

| Email | Password | Purpose |
|-------|----------|---------|
| test@test.local | testpass | Primary test account |
| testuser@example.com | password123 | Secondary test account |

- **Host**: localhost
- **Port**: 143 (IMAP plain text)
- **TLS**: Disabled for local testing
- **Authentication**: LOGIN method

### Features
- Native support for Apple Silicon Macs (and all platforms)
- No ARM emulation overhead
- Clean IMAP protocol implementation for testing
- Persistent mail storage via Docker volumes
- Health checks ensure readiness
- Minimal Python dependencies (asyncio only)

## Testing Strategy

### 1. Unit Tests
- Use mock IMAP for fast unit tests
- Test individual tool logic
- No external dependencies

### 2. Integration Tests
- Use Docker IMAP server
- Test real IMAP interactions
- Validate connection and basic operations

### 3. E2E Tests
- Use real email providers (Gmail/Outlook)
- Test with production-like setup
- Validate provider-specific behaviors

## Alternative Testing Options

### Gmail with App Password
1. Create a Gmail account for testing
2. Enable 2-factor authentication  
3. Generate an App Password
4. Use these credentials for testing

### Mock IMAP Server
For advanced unit testing, create a mock IMAP server:

```typescript
// src/test/mock-imap.ts
import { EventEmitter } from 'events'

export class MockImap extends EventEmitter {
  state = 'disconnected'
  
  connect() {
    setTimeout(() => {
      this.state = 'authenticated'
      this.emit('ready')
    }, 100)
  }
  
  getBoxes(callback: Function) {
    callback(null, {
      'INBOX': { attribs: [], children: [], delimiter: '/', name: 'INBOX' },
      'Sent': { attribs: [], children: [], delimiter: '/', name: 'Sent' }
    })
  }
  
  search(criteria: any[], callback: Function) {
    callback(null, [1, 2, 3])
  }
  
  fetch(uids: any[], options: any) {
    const fetch = new EventEmitter()
    setTimeout(() => {
      fetch.emit('message', {}, '1')
      fetch.emit('body', Buffer.from('Subject: Test Email\n\nTest content'))
      fetch.emit('end')
    }, 50)
    return fetch
  }
}
```

## Development Workflow

### Daily Development
1. Start test server: `docker-compose up -d`
2. Wait for health check to pass (5-10 seconds)
3. Load test env: `source .env.test`
4. Run development: `bun run dev`
5. Test with MCP client

### Testing with Real IMAP Server
```bash
# Start test server (waits for health check)
docker-compose up -d
docker-compose ps  # Verify health status

# Run MCP server in another terminal
export $(cat .env.test | xargs)
bun run dev

# In another terminal, test connection with node/bun
# (implement basic IMAP client test)
```

### Troubleshooting

#### Check Server Status
```bash
# View container logs
docker-compose logs dovecot-imap

# Check if server is responding
nc -zv localhost 143

# View running containers
docker-compose ps
```

#### Server Issues
```bash
# Restart the server
docker-compose restart dovecot-imap

# Rebuild the container
docker-compose up -d --build

# Reset all data and start fresh
docker-compose down -v
docker-compose up -d
```

#### Connection Issues
- Ensure port 143 is not in use: `lsof -i :143`
- Check firewall settings
- Verify credentials in `.env` file match `users` file
- Check Docker network: `docker network ls`

## Docker Compose Configuration

The `docker-compose.yml` uses a lightweight Python IMAP server with:
- IMAP server on port 143 (plain)
- LOGIN authentication
- Hardcoded test credentials (easily customizable)
- Persistent mail data directory
- Health checks to verify readiness
- Auto-restart policy for reliability
- Python 3.11 slim base image for minimal size

## Why Python-Based Server?

- **Apple Silicon Compatible**: Runs natively on M1/M4 Macs without emulation overhead
- **Universal**: Works on Linux, macOS, Windows without platform-specific issues
- **Simple**: Small codebase, easy to modify for testing needs
- **Fast**: No emulation layer, instant startup
- **Lightweight**: Python slim image, minimal resources

## Adding New Test Users

Edit the `imap_server.py` file and update the `self.users` dictionary:

```python
# In imap_server.py, around line 27
self.users = {
    'test@test.local': 'testpass',
    'testuser@example.com': 'password123',
    'newuser@example.com': 'newpassword'  # Add new user
}
```

Then restart the server:
```bash
docker-compose restart imap-server
```

## Extending the Server

The `imap_server.py` implements basic IMAP commands:
- `LOGIN` - User authentication
- `LIST` - List mailboxes
- `SELECT` / `EXAMINE` - Select mailbox
- `SEARCH` - Search emails (stub)
- `FETCH` - Fetch emails (stub)
- `CAPABILITY` - List server capabilities

Extend these handlers as needed for your MCP server development.