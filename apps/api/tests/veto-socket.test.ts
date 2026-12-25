import http from 'http'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { Server } from 'socket.io'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'
import { registerVetoHandlers, resetVetoRooms } from '../src/socket/veto'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    matches: { findUnique: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

const adminToken = signAccessToken({ userId: 'admin-id', role: 'ADMIN' })
const captainAToken = signAccessToken({ userId: 'cap-a', role: 'PLAYER' })
const strangerToken = signAccessToken({ userId: 'stranger', role: 'PLAYER' })

function waitFor(socket: Socket, event: string) {
  return new Promise<any>((resolve) => socket.once(event, resolve))
}

describe('veto socket', () => {
  let httpServer: http.Server
  let io: Server
  let base: string

  beforeEach((done) => {
    jest.clearAllMocks()
    resetVetoRooms()
    ;(prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1',
      team_a: { captain_id: 'cap-a' },
      team_b: { captain_id: 'cap-b' },
    })
    httpServer = http.createServer(app)
    io = new Server(httpServer, { cors: { origin: '*' } })
    registerVetoHandlers(io)
    httpServer.listen(0, () => {
      base = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`
      done()
    })
  })

  afterEach((done) => {
    io.close()
    httpServer.close(done)
  })

  afterAll(async () => { await (prisma as any).$disconnect() })

  it('rejects connection without token', async () => {
    const socket = ioc(`${base}/veto/match-1`, { transports: ['websocket'], forceNew: true })
    const err = await waitFor(socket, 'connect_error')
    expect(err.message).toMatch(/Unauthorized/)
    socket.close()
  })

  it('allows admin to join and emits state', async () => {
    const socket = ioc(`${base}/veto/match-1`, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token: adminToken },
    })
    const state = await waitFor(socket, 'veto:state')
    expect(state).toEqual({ matchId: 'match-1', state: 'WAITING' })
    socket.close()
  })

  it('authenticates an admin from the HttpOnly access cookie', async () => {
    const socket = ioc(`${base}/veto/match-1`, {
      transports: ['websocket'],
      forceNew: true,
      extraHeaders: { cookie: `access_token=${adminToken}` },
    })
    const state = await waitFor(socket, 'veto:state')
    expect(state).toEqual({ matchId: 'match-1', state: 'WAITING' })
    socket.close()
  })

  it('allows captain to join, rejects stranger', async () => {
    const cap = ioc(`${base}/veto/match-1`, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token: captainAToken },
    })
    const ok = await waitFor(cap, 'veto:state')
    expect(ok.state).toBe('WAITING')

    const stranger = ioc(`${base}/veto/match-1`, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token: strangerToken },
    })
    const errMsg = await waitFor(stranger, 'veto:error')
    expect(errMsg.message).toBe('Forbidden')
    cap.close()
    stranger.close()
  })

  it('admin can advance state machine', async () => {
    const socket = ioc(`${base}/veto/match-1`, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token: adminToken },
    })
    await waitFor(socket, 'veto:state')
    const nextP = waitFor(socket, 'veto:state')
    socket.emit('veto:start-rps')
    const next = await nextP
    expect(next.state).toBe('RPS')
    socket.close()
  })
})
