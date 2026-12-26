import http from 'http'
import { Server } from 'socket.io'
import app from './app'
import { registerVetoHandlers } from './socket/veto'

const jwtSecret = process.env.JWT_SECRET
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters')
}

const PORT = process.env.PORT || 4000

const server = http.createServer(app)
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
})

registerVetoHandlers(io)

server.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`)
})

export { server, io }
