#!/usr/bin/env node

import { EventEmitter } from 'events'
import { createServer } from 'net'

class MockImapServer extends EventEmitter {
  private server: any
  private connections: any[] = []
  
  constructor() {
    super()
    this.server = createServer((socket) => {
      this.handleConnection(socket)
    })
  }
  
  start(port = 143) {
    this.server.listen(port, () => {
      console.log(`Mock IMAP server listening on port ${port}`)
    })
  }
  
  stop() {
    this.server.close()
  }
  
  private handleConnection(socket: any) {
    console.log('New connection')
    this.connections.push(socket)
    
    socket.write('* OK [CAPABILITY IMAP4rev1 STARTTLS AUTH=PLAIN] Mock IMAP Server Ready\r\n')
    
    let state = 'unauthenticated'
    
    socket.on('data', (data: Buffer) => {
      const command = data.toString().trim()
      console.log('Received:', command)
      
      const parts = command.split(' ')
      const tag = parts[0]
      const cmd = parts[1]?.toUpperCase()
      
      switch (cmd) {
        case 'LOGIN':
          if (parts[2] && parts[3]) {
            state = 'authenticated'
            socket.write(`${tag} OK LOGIN completed\r\n`)
          } else {
            socket.write(`${tag} BAD LOGIN command\r\n`)
          }
          break
          
        case 'LIST':
          socket.write(`* LIST () "/" "INBOX"\r\n`)
          socket.write(`* LIST () "/" "Sent"\r\n`)
          socket.write(`${tag} OK LIST completed\r\n`)
          break
          
        case 'SELECT':
          if (parts[2] === 'INBOX') {
            socket.write(`* 3 EXISTS\r\n`)
            socket.write(`* 0 RECENT\r\n`)
            socket.write(`* OK [UIDVALIDITY 1] UIDs valid\r\n`)
            socket.write(`* OK [UIDNEXT 4] Predicted next UID\r\n`)
            socket.write(`* FLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft)\r\n`)
            socket.write(`* OK [PERMANENTFLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft \\*)] Flags permitted\r\n`)
            socket.write(`${tag} OK [READ-WRITE] SELECT completed\r\n`)
          }
          break
          
        case 'SEARCH':
          socket.write(`* SEARCH 1 2 3\r\n`)
          socket.write(`${tag} OK SEARCH completed\r\n`)
          break
          
        case 'FETCH':
          const uid = parts[2]
          if (uid === '1') {
            socket.write(`* 1 FETCH (UID 1 RFC822 {321}\r\n`)
            socket.write(`Subject: Test Email 1\r\n`)
            socket.write(`From: sender@test.local\r\n`)
            socket.write(`To: test@test.local\r\n`)
            socket.write(`Date: Fri, 15 Nov 2025 09:00:00 +0000\r\n`)
            socket.write(`\r\n`)
            socket.write(`This is test email 1 content.\r\n`)
            socket.write(`)\r\n`)
          } else if (uid === '2') {
            socket.write(`* 2 FETCH (UID 2 RFC822 {321}\r\n`)
            socket.write(`Subject: Test Email 2\r\n`)
            socket.write(`From: another@test.local\r\n`)
            socket.write(`To: test@test.local\r\n`)
            socket.write(`Date: Fri, 15 Nov 2025 08:00:00 +0000\r\n`)
            socket.write(`\r\n`)
            socket.write(`This is test email 2 content.\r\n`)
            socket.write(`)\r\n`)
          }
          socket.write(`${tag} OK FETCH completed\r\n`)
          break
          
        case 'STORE':
          socket.write(`* 1 FETCH (UID 1 FLAGS (\\Seen))\r\n`)
          socket.write(`${tag} OK STORE completed\r\n`)
          break
          
        case 'LOGOUT':
          socket.write(`* BYE IMAP4rev1 Server logging out\r\n`)
          socket.write(`${tag} OK LOGOUT completed\r\n`)
          socket.end()
          break
          
        case 'CAPABILITY':
          socket.write(`* CAPABILITY IMAP4rev1 STARTTLS AUTH=PLAIN\r\n`)
          socket.write(`${tag} OK CAPABILITY completed\r\n`)
          break
          
        default:
          socket.write(`${tag} BAD Command not recognized\r\n`)
      }
    })
    
    socket.on('end', () => {
      console.log('Connection ended')
      const index = this.connections.indexOf(socket)
      if (index > -1) {
        this.connections.splice(index, 1)
      }
    })
    
    socket.on('error', (err: Error) => {
      console.error('Socket error:', err)
    })
  }
}

// Start the mock server
const server = new MockImapServer()
server.start(143)

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down mock IMAP server...')
  server.stop()
  process.exit(0)
})

process.on('SIGTERM', () => {
  console.log('\nShutting down mock IMAP server...')
  server.stop()
  process.exit(0)
})