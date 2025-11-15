import { ImapMcpServer } from './server.js'

const server = new ImapMcpServer()
await server.start()
