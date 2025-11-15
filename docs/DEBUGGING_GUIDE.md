# Debugging Guide for Email MCP Server

This guide helps you diagnose issues with the Email MCP Server, particularly with write operations like moving or deleting emails.

## Common Issues & Solutions

### Issue: "Mailbox is read-only" Error on Write Operations

**Symptoms:**
- Trying to move an email returns "mailbox is read-only"
- Trying to delete an email returns "mailbox is read-only"
- Trying to mark an email returns "mailbox is read-only"
- Even though `IMAP_READ_ONLY=false` is configured

**Root Cause:**
The issue is often in the `selectMailbox()` function call. The IMAP `openBox()` function takes a second parameter:
```typescript
openBox(mailbox, readOnly, callback)
```

- `readOnly: true` = Open mailbox read-only (cannot modify)
- `readOnly: false` = Open mailbox read-write (can modify)

If the tools are calling `selectMailbox()` with `readOnly: true`, the mailbox opens in read-only mode regardless of the MCP configuration.

**Solution:**
Ensure all write operations call `selectMailbox()` with `readOnly: false`:

```typescript
// WRONG ❌
await selectMailbox(imap, mailbox, true)  // Opens read-only

// CORRECT ✅
await selectMailbox(imap, mailbox, false)  // Opens read-write
```

**Tools Affected (and Fixed):**
- ✅ `mark_email` - Fixed: now uses `false`
- ✅ `move_email` - Fixed: now uses `false`
- ✅ `delete_email` - Fixed: now uses `false`

### Issue: Server-Side Read-Only Mailboxes

**Symptoms:**
- Error message: "Selected mailbox is read-only"
- Even with correct code, operations fail

**Root Cause:**
Some IMAP servers have server-side read-only mailboxes that cannot be modified at all. For example:
- Sent/Drafts/Trash folders on some providers might be read-only
- Shared mailboxes might have restricted permissions
- Some Proton Bridge folders might be protected

**How to Check:**
1. List mailboxes and check the `attribs` field
2. Look for `\\NoInferiors`, `\\All`, `\\Archive` attributes
3. Some servers won't allow modifications to certain system folders

**Solutions:**
- Try writing to a different mailbox first (e.g., a custom folder)
- Check your IMAP provider's documentation for folder restrictions
- Some operations might require special permissions

### Issue: IMAP_READ_ONLY Configuration Not Being Respected

**Symptoms:**
- Set `IMAP_READ_ONLY=true` but write operations still work (or vice versa)

**Understanding the Flag:**
The MCP-level `IMAP_READ_ONLY` flag controls whether the server allows write operations at all. It's separate from the IMAP protocol's read-only mode.

**Configuration Levels:**
1. **MCP-Level (IMAP_READ_ONLY)** - Controls if server allows write tools
   - `IMAP_READ_ONLY=true` → All write operations blocked by MCP
   - `IMAP_READ_ONLY=false` → Write operations allowed by MCP

2. **IMAP Protocol Level (readOnly parameter)** - Controls mailbox mode
   - `readOnly: true` → Mailbox opened read-only (no modifications possible)
   - `readOnly: false` → Mailbox opened read-write (modifications possible)

Both must be correctly configured!

**To Verify MCP-Level Setting:**
Try moving an email. If you get this error:
```
Server is in read-only mode. The "move_email" operation is not permitted. 
Set IMAP_READ_ONLY=false to enable write operations.
```
Then `IMAP_READ_ONLY=true` is set (which is correct if you want read-only).

## Debugging Checklist

### Step 1: Verify Configuration

```bash
# Check environment variables are set correctly
echo $IMAP_HOST
echo $IMAP_PORT
echo $IMAP_USER
echo $IMAP_READ_ONLY  # Should be false for write operations
```

**Expected values for write operations:**
```bash
IMAP_HOST=127.0.0.1
IMAP_PORT=1143
IMAP_TLS=true
IMAP_STARTTLS=true
IMAP_READ_ONLY=false    # ← Critical!
```

### Step 2: Verify Connection Works

Try a read operation first:
```
"List my mailboxes"
"Search for unread emails"
"Fetch the first email"
```

If these work, the connection is good. If they fail, debug connection issues first.

### Step 3: Test Write Operations in Order

1. **Test mark_email (safest):**
   ```
   "Mark the first email as read"
   ```
   If this works, the mailbox is writable.

2. **Test move_email:**
   ```
   "Move the first email to Archive"
   ```
   If this works, mailbox operations are enabled.

3. **Test delete_email:**
   ```
   "Delete the first email"
   ```

### Step 4: Check Error Messages

**Error: "mailbox is read-only"**
- This is from the IMAP server
- Check if it's a system folder with restrictions
- Try a custom folder instead

**Error: "Server is in read-only mode"**
- This is from the MCP server
- Check `IMAP_READ_ONLY` configuration
- Set it to `false` if you want write operations

**Error: "Failed to select mailbox"**
- Mailbox name is wrong or doesn't exist
- Use `list_mailboxes` to see exact folder names
- Note: Folder names are case-sensitive on some servers

## Understanding the Code Flow

### Move Email Operation Flow

```
1. Claude/User: "Move email 123 to Archive"
   ↓
2. MCP Server receives move_email request
   ↓
3. Check IMAP_READ_ONLY setting
   - If true: Return "Server is in read-only mode" error
   - If false: Continue
   ↓
4. Call handleMoveEmail(args, imap)
   ↓
5. selectMailbox(imap, fromMailbox, false)  ← Opens mailbox READ-WRITE
   ↓
6. imap.copy(uid, targetMailbox)            ← Copies email
   ↓
7. imap.setFlags(uid, '\\Deleted')          ← Marks for deletion
   ↓
8. imap.expunge()                           ← Removes deleted email
   ↓
9. Return success
```

If you get "mailbox is read-only" at step 5, the `selectMailbox()` call has `readOnly: true`.

### Mark Email Operation Flow

```
1. Claude/User: "Mark email 123 as read"
   ↓
2. Check IMAP_READ_ONLY
   ↓
3. selectMailbox(imap, mailbox, false)    ← Opens mailbox READ-WRITE
   ↓
4. imap.setFlags(uid, '\\Seen')            ← Sets read flag
   ↓
5. Return success
```

## Environment Variable Reference

| Variable | Type | Default | Purpose |
|----------|------|---------|---------|
| `IMAP_HOST` | string | (required) | IMAP server hostname |
| `IMAP_PORT` | number | 993 | IMAP port (993 = implicit TLS, 1143 = STARTTLS) |
| `IMAP_USER` | string | (required) | Email address |
| `IMAP_PASS` | string | (required) | Password |
| `IMAP_TLS` | boolean | true | Enable TLS |
| `IMAP_STARTTLS` | boolean | false | Enable STARTTLS (for port 1143) |
| `IMAP_READ_ONLY` | boolean | false | Prevent write operations |

## Proton Bridge Specific Debugging

### Verify Proton Bridge is Running

```bash
# Check if Proton Bridge is listening
lsof -i :1143  # IMAP
lsof -i :1025  # SMTP

# Or use netstat
netstat -tuln | grep 1143
netstat -tuln | grep 1025
```

### Test Connection Manually

```bash
# Test IMAP connection
telnet 127.0.0.1 1143

# Test SMTP connection  
telnet 127.0.0.1 1025

# Should get responses like:
# * OK [CAPABILITY ...] Dovecot ready.
# 220 mail.example.com ESMTP ready
```

### Proton Bridge Troubleshooting

**Issue: Connection refused**
- Proton Bridge not running
- Check system tray/menu bar
- Verify ports 1143 and 1025 are open

**Issue: Authentication failed**
- Using wrong password
- Get the password from Proton Bridge Settings
- It's different from your ProtonMail password

**Issue: STARTTLS errors**
- Ensure `IMAP_STARTTLS=true`
- Ensure `IMAP_TLS=true`
- Both must be set for port 1143

## Logging Information Available

Currently, the server provides error messages through the response content. To get more detailed logging:

### Enable Detailed Error Information

The server returns error messages in this format:
```json
{
  "content": [
    {
      "type": "text",
      "text": "Error (ERROR_CODE): Detailed error message"
    }
  ],
  "isError": true
}
```

**Error codes to look for:**
- `CONNECTION_FAILED` - Can't connect to IMAP server
- `MAILBOX_NOT_FOUND` - Folder doesn't exist or can't be opened
- `MARK_FAILED` - Can't mark/delete emails (often read-only related)
- `AUTHENTICATION_FAILED` - Wrong credentials
- `SEARCH_FAILED` - Search operation failed

### How to Report Issues

When reporting issues, include:

1. **Configuration** (without passwords):
   ```bash
   echo "IMAP_HOST=$IMAP_HOST"
   echo "IMAP_PORT=$IMAP_PORT"
   echo "IMAP_TLS=$IMAP_TLS"
   echo "IMAP_STARTTLS=$IMAP_STARTTLS"
   echo "IMAP_READ_ONLY=$IMAP_READ_ONLY"
   ```

2. **The operation you tried:**
   ```
   e.g., "Move email 123 to Archive"
   ```

3. **The full error message:**
   ```
   e.g., "Error (MARK_FAILED): [TRYCREATE] Mailbox doesn't exist"
   ```

4. **Any previous successful operations:**
   ```
   e.g., "list_mailboxes worked, but move_email failed"
   ```

## Future Improvements

Planned improvements for better debugging:

- [ ] Optional debug logging mode (environment variable)
- [ ] More detailed error messages with suggested fixes
- [ ] Capability detection (what operations the server supports)
- [ ] Mailbox attribute reporting (read-only detection)
- [ ] Connection state monitoring
- [ ] Operation timing/performance metrics

## Quick Fixes Summary

| Error | Fix |
|-------|-----|
| "mailbox is read-only" | Verify code uses `selectMailbox(imap, mailbox, false)` |
| "operation not permitted" | Check `IMAP_READ_ONLY=false` |
| "doesn't exist" | Verify folder name with `list_mailboxes` |
| "Failed to select mailbox" | Mailbox might have special characters or wrong name |
| "Authentication failed" | Check IMAP_USER and IMAP_PASS |
| "Connection refused" | Check IMAP_HOST:IMAP_PORT are correct |
| "STARTTLS" errors | Add `IMAP_STARTTLS=true` for port 1143 |

---

For more help, see:
- [README.md](README.md) - Main documentation
- [PROTON_BRIDGE_SETUP.md](PROTON_BRIDGE_SETUP.md) - Proton Bridge specific setup
