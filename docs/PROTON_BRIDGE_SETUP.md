# Proton Bridge MCP Server Setup Guide

This guide shows you how to configure the Email MCP Server to work with **Proton Bridge** using STARTTLS security.

## Prerequisites

1. **Proton Bridge** installed and running on your machine
   - Download from: https://proton.me/bridge
   - Start Proton Bridge before using the MCP server

2. **Email MCP Server** built and ready
   ```bash
   npm install
   npm run build
   ```

## Key Configuration Details

### Understanding Proton Bridge Ports

When you start Proton Bridge, it displays the connection details:

```
IMAP Settings:
Address: 127.0.0.1
Port: 1143
Security: TLS

SMTP Settings:
Address: 127.0.0.1
Port: 1025
Security: STARTTLS
```

- **IMAP uses implicit TLS** (port 1143) - TLS from connection start
- **SMTP uses STARTTLS** (port 1025) - Unencrypted start, then upgrade to TLS

## Configuration Examples

### Claude Desktop Configuration

**File location:**
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

**Configuration:**

```json
{
  "mcpServers": {
    "email": {
      "command": "node",
      "args": ["/path/to/email-mcp-server/dist/index.js"],
      "env": {
        "IMAP_HOST": "127.0.0.1",
        "IMAP_PORT": "1143",
        "IMAP_USER": "your-email@proton.me",
        "IMAP_PASS": "YOUR_BRIDGE_PASSWORD_HERE",
        "IMAP_TLS": "true",
        "IMAP_STARTTLS": "true",
        "IMAP_READ_ONLY": "false",
        "SMTP_HOST": "127.0.0.1",
        "SMTP_PORT": "1025",
        "SMTP_USER": "your-email@proton.me",
        "SMTP_PASS": "YOUR_BRIDGE_PASSWORD_HERE",
        "SMTP_SECURE": "false",
        "SMTP_TLS": "true",
        "SMTP_READ_ONLY": "false"
      }
    }
  }
}
```

**Replace these values:**
- `/path/to/email-mcp-server` → Absolute path to your cloned repository
- `your-email@proton.me` → Your ProtonMail email address
- `your-bridge-password` → The password shown in Proton Bridge

### OpenCode Configuration

**File location:** `opencode.jsonc` in your project root

**Configuration:**

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "email": {
      "type": "local",
      "command": ["node", "/path/to/email-mcp-server/dist/index.js"],
      "enabled": true,
      "environment": {
        "IMAP_HOST": "127.0.0.1",
        "IMAP_PORT": "1143",
        "IMAP_USER": "your-email@proton.me",
        "IMAP_PASS": "YOUR_BRIDGE_PASSWORD_HERE",
        "IMAP_TLS": "true",
        "IMAP_STARTTLS": "true",
        "IMAP_READ_ONLY": "false",
        "SMTP_HOST": "127.0.0.1",
        "SMTP_PORT": "1025",
        "SMTP_USER": "your-email@proton.me",
        "SMTP_PASS": "YOUR_BRIDGE_PASSWORD_HERE",
        "SMTP_SECURE": "false",
        "SMTP_TLS": "true",
        "SMTP_READ_ONLY": "false"
      }
    }
  }
}
```

### Environment File (.env)

If running directly without an MCP client:

```bash
# IMAP Configuration for Proton Bridge (STARTTLS on port 1143)
IMAP_HOST=127.0.0.1
IMAP_PORT=1143
IMAP_USER=your-email@proton.me
IMAP_PASS=your-bridge-password
IMAP_TLS=true
IMAP_STARTTLS=true
IMAP_READ_ONLY=false

# SMTP Configuration for Proton Bridge (STARTTLS on port 1025)
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_USER=your-email@proton.me
SMTP_PASS=your-bridge-password
SMTP_SECURE=false
SMTP_TLS=true
SMTP_READ_ONLY=false
```

Then start:
```bash
npm run build
npm start
```

## Understanding the STARTTLS Configuration

### Why These Settings?

| Setting | Value | Reason |
|---------|-------|--------|
| `IMAP_PORT` | `1143` | Proton Bridge IMAP port |
| `IMAP_TLS` | `true` | Enable TLS encryption |
| `IMAP_STARTTLS` | `true` | **Enable STARTTLS upgrade mode** (required for port 1143) |
| `SMTP_PORT` | `1025` | Proton Bridge SMTP port |
| `SMTP_SECURE` | `false` | Connection starts unencrypted (required for STARTTLS) |
| `SMTP_TLS` | `true` | nodemailer will issue STARTTLS command |

### IMAP STARTTLS Flow

When connecting to Proton Bridge IMAP (port 1143):

1. **Initial Connection**: TCP connection to `127.0.0.1:1143` (unencrypted)
2. **STARTTLS Command**: Client sends `STARTTLS` command to IMAP server
3. **TLS Upgrade**: Connection upgrades to encrypted (TLS handshake)
4. **Authentication**: Login credentials sent over encrypted connection
5. **Fetch Emails**: Browse mailboxes and read emails securely

### SMTP STARTTLS Flow

When connecting to Proton Bridge SMTP (port 1025):

1. **Initial Connection**: TCP connection to `127.0.0.1:1025` (unencrypted)
2. **STARTTLS Command**: Client sends `STARTTLS` to server
3. **TLS Upgrade**: Connection upgrades to encrypted (TLS handshake)
4. **Authentication**: Login credentials sent over encrypted connection
5. **Send Email**: Safe to send messages

### Why These Settings?

- `IMAP_STARTTLS=true` tells the IMAP connection manager to use STARTTLS negotiation for non-993 ports
- `IMAP_TLS=true` enables TLS support
- **For port 1143, BOTH settings are required**: `IMAP_TLS=true` + `IMAP_STARTTLS=true`

- `SMTP_SECURE=false` means start unencrypted (opposite of implicit SSL)
- `SMTP_TLS=true` enables STARTTLS upgrade
- **For port 1025: always use `SMTP_SECURE=false` with `SMTP_TLS=true`**

### Port Comparison

| Port | Protocol | IMAP_TLS | IMAP_STARTTLS | How It Works |
|------|----------|----------|---------------|--------------|
| 993 | Implicit TLS | `true` | `false` (optional) | TLS from the start |
| 1143 | STARTTLS | `true` | `true` | Plain → upgrade via STARTTLS |
| 143 | STARTTLS | `true` | `true` | Plain → upgrade via STARTTLS |

## Testing Your Setup

### 1. Verify Proton Bridge is Running

```bash
# Check if Proton Bridge is listening
lsof -i :1143  # Should show LISTEN on port 1143
lsof -i :1025  # Should show LISTEN on port 1025
```

### 2. Test with Claude Desktop

- Restart Claude Desktop after updating the config
- Look for "email" in the MCP servers list
- Try: "List my mailboxes" or "Search for unread emails"

### 3. Test with OpenCode

```bash
# After updating opencode.jsonc
npm run build
npm start
```

### 4. Test Direct Connection

```bash
node dist/index.js
# Server should start and connect to Proton Bridge
# Look for: "IMAP MCP Server running on stdio"
```

## Troubleshooting

### Connection Refused

**Problem:** `Error: ECONNREFUSED`

**Solution:** 
- Ensure Proton Bridge is running and listening on the correct ports
- Check port numbers match what Proton Bridge displays
- On macOS, Proton Bridge must be running in the system tray

### Authentication Failed

**Problem:** `AUTHENTICATION_FAILED`

**Solution:**
- Verify credentials match Proton Bridge settings
- Use the password displayed in Proton Bridge (not your ProtonMail password)
- ProtonMail accounts use different credentials in Bridge

### STARTTLS Negotiation Failed

**Problem:** `TLS negotiation failed` or `STARTTLS not supported`

**Solution:**
- Ensure `SMTP_SECURE=false` (not `true`)
- Ensure `SMTP_TLS=true`
- Ensure `SMTP_PORT=1025` (not 587 or 465)
- Check Proton Bridge is showing "STARTTLS" in settings

### Connection Timeout

**Problem:** Connection takes too long or times out

**Solution:**
- Verify Proton Bridge is running (check system tray/menu bar)
- Try: `telnet 127.0.0.1 1143` or `telnet 127.0.0.1 1025`
- Check if firewall is blocking localhost connections
- Restart Proton Bridge

## Available Tools

Once connected, you can use these 9 tools:

### IMAP Tools (Read Emails)
- `list_mailboxes` - Browse your folders
- `search_emails` - Find messages by criteria
- `fetch_email` - Read full email content
- `mark_email` - Mark as read/flagged
- `move_email` - Move between folders
- `delete_email` - Archive or delete

### SMTP Tools (Send Emails)
- `send_email` - Send new messages
- `create_draft` - Save to Drafts
- `reply_to_email` - Reply with threading

## Example Prompts for Claude

Once configured, try these:

```
"List all my unread emails from the last week"
"Search for emails from john@example.com"
"Show me my email folder structure"
"Mark all unread emails in INBOX as read"
"Send an email to alice@proton.me with subject 'Hello'"
"Reply to the last email saying 'Thanks for reaching out!'"
```

## Advanced: Read-Only Mode

For safer exploration, start with read-only mode:

```json
{
  "env": {
    "IMAP_READ_ONLY": "true",
    "SMTP_READ_ONLY": "true"
  }
}
```

Then enable after testing:
```json
{
  "env": {
    "IMAP_READ_ONLY": "false",
    "SMTP_READ_ONLY": "false"
  }
}
```

## Multiple Email Accounts

To use multiple Proton Bridge accounts, create separate MCP server entries:

```json
{
  "mcpServers": {
    "email-account-1": {
      "command": "node",
      "args": ["/path/to/email-mcp-server/dist/index.js"],
      "env": {
        "IMAP_USER": "first-email@proton.me",
        "SMTP_USER": "first-email@proton.me",
        ...
      }
    },
    "email-account-2": {
      "command": "node",
      "args": ["/path/to/email-mcp-server/dist/index.js"],
      "env": {
        "IMAP_USER": "second-email@proton.me",
        "SMTP_USER": "second-email@proton.me",
        ...
      }
    }
  }
}
```

## More Information

- **Proton Bridge Docs**: https://proton.me/support/bridge
- **Email MCP Server Repo**: See main README.md
- **nodemailer (SMTP driver)**: https://nodemailer.com/

## Support

For issues:
1. Check that Proton Bridge is running and shows the correct ports
2. Verify the ports in your config match Proton Bridge display
3. Ensure `SMTP_SECURE=false` and `SMTP_TLS=true` for STARTTLS
4. Test the bridge connection manually if possible
