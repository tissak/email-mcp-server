#!/usr/bin/env python3
"""
Simple IMAP server for local testing - runs natively on any platform including Apple Silicon.
Provides basic IMAP functionality for MCP server development.
"""

import asyncio
import ssl
import os
from imaplib import IMAP4
from pathlib import Path
import json
from email.message import EmailMessage
from email import message_from_string
from datetime import datetime
import socket

class SimpleIMAPHandler:
    """Minimal IMAP protocol handler for testing"""
    
    def __init__(self, reader, writer):
        self.reader = reader
        self.writer = writer
        self.authenticated = False
        self.current_mailbox = None
        self.user = None
        self.mail_dir = Path('/app/mail_data')
        self.mail_dir.mkdir(exist_ok=True)
        
        # Test users - load from environment variables
        self.users = {
            os.getenv('IMAP_TEST_USER_1', 'test@test.local'): os.getenv('IMAP_TEST_PASS_1', 'testpass'),
            os.getenv('IMAP_TEST_USER_2', 'testuser@example.com'): os.getenv('IMAP_TEST_PASS_2', 'password123')
        }
    
    async def handle_client(self):
        """Main client handler"""
        try:
            # Send greeting
            await self.send(b'* OK [CAPABILITY IMAP4rev1 SASL-IR LOGIN PLAIN] localhost ready')
            
            while True:
                line = await self.reader.readline()
                if not line:
                    break
                
                await self.process_command(line.decode().strip())
        except Exception as e:
            print(f"Client error: {e}")
        finally:
            self.writer.close()
            await self.writer.wait_closed()
    
    async def send(self, data):
        """Send data to client"""
        if isinstance(data, str):
            data = (data + '\r\n').encode()
        elif isinstance(data, bytes):
            data = data + b'\r\n'
        self.writer.write(data)
        await self.writer.drain()
    
    async def process_command(self, line):
        """Process IMAP command"""
        parts = line.split(None, 2)
        if len(parts) < 2:
            return
        
        tag = parts[0]
        command = parts[1].upper()
        args = parts[2] if len(parts) > 2 else ''
        
        try:
            if command == 'LOGIN':
                await self.handle_login(tag, args)
            elif command == 'CAPABILITY':
                await self.send(f'* CAPABILITY IMAP4rev1 SASL-IR LOGIN PLAIN')
                await self.send(f'{tag} OK CAPABILITY completed')
            elif command == 'LOGOUT':
                await self.send(f'* BYE Goodbye')
                await self.send(f'{tag} OK LOGOUT completed')
                self.writer.close()
            elif command == 'LIST':
                await self.handle_list(tag, args)
            elif command == 'SELECT':
                await self.handle_select(tag, args)
            elif command == 'EXAMINE':
                await self.handle_examine(tag, args)
            elif command == 'SEARCH':
                await self.handle_search(tag, args)
            elif command == 'FETCH':
                await self.handle_fetch(tag, args)
            elif command == 'UID':
                await self.handle_uid(tag, args)
            elif command == 'STORE':
                await self.handle_store(tag, args)
            elif command == 'COPY':
                await self.handle_copy(tag, args)
            elif command == 'EXPUNGE':
                await self.handle_expunge(tag, args)
            elif command == 'SETFLAGS' or command == 'FLAGS':
                # Handle FLAGS/SETFLAGS
                await self.send(f'{tag} OK FLAGS completed')
            elif command == 'NOOP':
                await self.send(f'{tag} OK NOOP completed')
            else:
                # Log unknown commands for debugging
                print(f"Unknown command: {command}")
                await self.send(f'{tag} NO Unknown command: {command}')
        except Exception as e:
            print(f"Command error: {e}")
            await self.send(f'{tag} BAD {str(e)}')
    
    async def handle_login(self, tag, args):
        """Handle LOGIN command"""
        parts = args.split()
        if len(parts) < 2:
            await self.send(f'{tag} NO Invalid LOGIN format')
            return
        
        user = parts[0].strip('"')
        password = parts[1].strip('"')
        
        if user in self.users and self.users[user] == password:
            self.authenticated = True
            self.user = user
            await self.send(f'{tag} OK [CAPABILITY IMAP4rev1] LOGIN completed')
        else:
            await self.send(f'{tag} NO [AUTHENTICATIONFAILED] Invalid credentials')
    
    def _ensure_test_emails(self):
        """Create test emails if they don't exist"""
        test_email_1 = """From: sender@example.com
To: test@test.local
Subject: Test Email 1
Date: Fri, 15 Nov 2024 10:00:00 +0000
Message-ID: <test1@example.com>
MIME-Version: 1.0
Content-Type: text/plain; charset="UTF-8"

This is the first test email body.
It contains some sample content for testing.
"""
        
        test_email_2 = """From: another@example.com
To: test@test.local
Subject: Test Email 2 - Important
Date: Fri, 15 Nov 2024 11:00:00 +0000
Message-ID: <test2@example.com>
MIME-Version: 1.0
Content-Type: text/plain; charset="UTF-8"

This is the second test email body.
Testing search and fetch functionality.
"""
        
        inbox_path = self.mail_dir / 'INBOX'
        inbox_path.mkdir(exist_ok=True)
        
        email1_path = inbox_path / '1'
        email2_path = inbox_path / '2'
        
        if not email1_path.exists():
            email1_path.write_text(test_email_1)
        
        if not email2_path.exists():
            email2_path.write_text(test_email_2)
    
    async def handle_list(self, tag, args):
        """Handle LIST command"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        await self.send(f'* LIST (\\HasNoChildren) "/" "INBOX"')
        await self.send(f'* LIST (\\HasNoChildren) "/" "Sent"')
        await self.send(f'* LIST (\\HasNoChildren) "/" "Drafts"')
        await self.send(f'* LIST (\\HasNoChildren) "/" "Trash"')
        await self.send(f'{tag} OK LIST completed')
    
    async def handle_select(self, tag, mailbox):
        """Handle SELECT command"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        mailbox = mailbox.strip('"')
        self.current_mailbox = mailbox
        
        # Create test emails in INBOX if needed
        if mailbox == 'INBOX':
            self._ensure_test_emails()
            message_count = 2
        else:
            message_count = 0
        
        # Return mailbox info
        await self.send(f'* FLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft)')
        await self.send(f'* OK [PERMANENTFLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft \\*)]')
        await self.send(f'* {message_count} EXISTS')
        await self.send(f'* 0 RECENT')
        await self.send(f'* OK [UIDVALIDITY 1] UID validity status')
        await self.send(f'* OK [UIDNEXT {message_count + 1}] Predicted next UID')
        await self.send(f'{tag} OK [READ-WRITE] SELECT completed')
    
    async def handle_examine(self, tag, mailbox):
        """Handle EXAMINE command (read-only SELECT)"""
        await self.handle_select(tag, mailbox)
    
    async def handle_uid(self, tag, args):
        """Handle UID command (UID SEARCH, UID FETCH, etc.)"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        parts = args.split(None, 1)
        if not parts:
            await self.send(f'{tag} BAD Invalid UID command')
            return
        
        subcommand = parts[0].upper()
        subargs = parts[1] if len(parts) > 1 else ''
        
        if subcommand == 'SEARCH':
            # Handle UID SEARCH
            if not self.current_mailbox:
                await self.send(f'{tag} NO No mailbox selected')
                return
            
            if self.current_mailbox == 'INBOX':
                await self.send(f'* SEARCH 1 2')
            else:
                await self.send(f'* SEARCH')
            
            await self.send(f'{tag} OK SEARCH completed')
        
        elif subcommand == 'FETCH':
            # Handle UID FETCH
            parts = subargs.split(None, 1)
            if not parts:
                await self.send(f'{tag} BAD Invalid UID FETCH command')
                return
            
            uid = parts[0]
            
            if self.current_mailbox == 'INBOX' and uid in ('1', '2'):
                # Read email from file
                email_path = self.mail_dir / 'INBOX' / uid
                if email_path.exists():
                    email_content = email_path.read_text()
                    msg_size = len(email_content.encode())
                    await self.send(f'* {uid} FETCH (FLAGS (\\Seen) UID {uid} BODY[] {{{msg_size}}}')
                    await self.send(email_content)
                    await self.send(f')')
                    await self.send(f'{tag} OK FETCH completed')
                else:
                    await self.send(f'{tag} NO [NOTFOUND] UID not found')
            else:
                await self.send(f'{tag} NO [NOTFOUND] UID not found')
        
        elif subcommand == 'STORE':
            # Handle UID STORE (for setting flags)
            parts = subargs.split(None, 1)
            if len(parts) < 1:
                await self.send(f'{tag} BAD Invalid UID STORE command')
                return
            
            uid = parts[0]
            # Just return OK for all STORE commands
            await self.send(f'{tag} OK STORE completed')
        
        elif subcommand == 'COPY':
            # Handle UID COPY (for moving emails)
            parts = subargs.split(None, 1)
            if len(parts) < 2:
                await self.send(f'{tag} BAD Invalid UID COPY command')
                return
            
            uid = parts[0]
            target_mailbox = parts[1].strip('"')
            # Just return OK for all COPY commands
            await self.send(f'{tag} OK COPY completed')
        
        else:
            await self.send(f'{tag} NO Unknown UID subcommand: {subcommand}')
    
    async def handle_search(self, tag, args):
        """Handle SEARCH command"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        if not self.current_mailbox:
            await self.send(f'{tag} NO No mailbox selected')
            return
        
        # Return UIDs based on mailbox
        if self.current_mailbox == 'INBOX':
            await self.send(f'* SEARCH 1 2')
        else:
            await self.send(f'* SEARCH')
        
        await self.send(f'{tag} OK SEARCH completed')
    
    async def handle_store(self, tag, args):
        """Handle STORE command (for setting flags)"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        if not self.current_mailbox:
            await self.send(f'{tag} NO No mailbox selected')
            return
        
        # Simple implementation - just acknowledge it worked
        # Parse: "1 +FLAGS (\Seen)"
        parts = args.split(None, 2)
        if len(parts) < 2:
            await self.send(f'{tag} BAD Invalid STORE command')
            return
        
        uid = parts[0]
        # Just return OK for all STORE commands
        await self.send(f'{tag} OK STORE completed')
    
    async def handle_fetch(self, tag, args):
        """Handle FETCH command"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        if not self.current_mailbox:
            await self.send(f'{tag} NO No mailbox selected')
            return
        
        # Parse FETCH arguments (simple: "1 (BODY[])" or "1 BODY[]")
        parts = args.split(None, 1)
        if not parts:
            await self.send(f'{tag} BAD Invalid FETCH command')
            return
        
        uid = parts[0]
        
        if self.current_mailbox == 'INBOX' and uid in ('1', '2'):
            # Read email from file
            email_path = self.mail_dir / 'INBOX' / uid
            if email_path.exists():
                email_content = email_path.read_text()
                # Calculate message size
                msg_size = len(email_content.encode())
                await self.send(f'* {uid} FETCH (FLAGS (\\Seen) UID {uid} BODY[] {{{msg_size}}}')
                await self.send(email_content)
                await self.send(f')')
        
        await self.send(f'{tag} OK FETCH completed')
    
    async def handle_copy(self, tag, args):
        """Handle COPY command"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        if not self.current_mailbox:
            await self.send(f'{tag} NO No mailbox selected')
            return
        
        # Simple implementation - just acknowledge it worked
        # COPY command: "1 Archive" copies UID 1 to Archive mailbox
        await self.send(f'{tag} OK COPY completed')
    
    async def handle_expunge(self, tag, args):
        """Handle EXPUNGE command"""
        if not self.authenticated:
            await self.send(f'{tag} NO Not authenticated')
            return
        
        if not self.current_mailbox:
            await self.send(f'{tag} NO No mailbox selected')
            return
        
        # Simple implementation - just acknowledge it worked
        # In real implementation, this would remove messages marked with \Deleted flag
        await self.send(f'{tag} OK EXPUNGE completed')


async def main():
    """Start IMAP server"""
    server = await asyncio.start_server(
        lambda r, w: SimpleIMAPHandler(r, w).handle_client(),
        '0.0.0.0',
        143
    )
    
    addr = server.sockets[0].getsockname()
    print(f'IMAP server listening on {addr[0]}:{addr[1]}')
    print(f'Test credentials:')
    print(f'  {os.getenv("IMAP_TEST_USER_1", "test@test.local")} / {os.getenv("IMAP_TEST_PASS_1", "testpass")}')
    print(f'  {os.getenv("IMAP_TEST_USER_2", "testuser@example.com")} / {os.getenv("IMAP_TEST_PASS_2", "password123")}')
    
    async with server:
        await server.serve_forever()


if __name__ == '__main__':
    asyncio.run(main())
