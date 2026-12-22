import http from 'http'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { Server } from 'socket.io'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'
import { registerVetoHandlers, resetVetoRooms, setRpsTimeoutMs } from '../src/socket/veto'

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
const captainBToken = signAccessToken({ userId: 'cap-b', role: 'PLAYER' })

function waitFor(socket: Socket, event: string) {
  return new Promise<any>((resolve) => socket.once(event, resolve))
}

describe('veto RPS', () => {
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
    setRpsTimeoutMs(50)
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

  async function connectCaptain(token: string) {
    const socket = ioc(`${base}/veto/match-1`, {
      transports: ['websocket'],
      forceNew: true,
      auth: { token },
    })
    await waitFor(socket, 'veto:state')
    return socket
  }

  it('resolves win and emits rps-result + rps-winner', async () => {
    const a = await connectCaptain(captainAToken)
    const b = await connectCaptain(captainBToken)
    const admin = ioc(`${base}/veto/match-1`, { transports: ['websocket'], forceNew: true, auth: { token: adminToken } })
    await waitFor(admin, 'veto:state')
    const rpsStateP = waitFor(a, 'veto:state')
    admin.emit('veto:start-rps')
    await rpsStateP

    const resultP = waitFor(a, 'rps-result')
    const winnerP = waitFor(a, 'rps-winner')
    a.emit('rps-submit', { choice: 'rock' })
    b.emit('rps-submit', { choice: 'scissors' })

    const result = await resultP
    expect(result.result).toBe('win')
    expect(result.winnerUserId).toBe('cap-a')
    expect(result.submissions).toEqual({ 'cap-a': 'rock', 'cap-b': 'scissors' })

    const winner = await winnerP
    expect(winner.winnerUserId).toBe('cap-a')
    a.close(); b.close(); admin.close()
  })

  it('tie triggers redo (no winner, round increments)', async () => {
    const a = await connectCaptain(captainAToken)
    const b = await connectCaptain(captainBToken)
    const admin = ioc(`${base}/veto/match-1`, { transports: ['websocket'], forceNew: true, auth: { token: adminToken } })
    await waitFor(admin, 'veto:state')
    const s1 = waitFor(a, 'veto:state')
    admin.emit('veto:start-rps')
    await s1

    const tieP = waitFor(a, 'rps-result')
    a.emit('rps-submit', { choice: 'rock' })
    b.emit('rps-submit', { choice: 'rock' })
    const tie = await tieP
    expect(tie.result).toBe('tie')
    expect(tie.round).toBe(1)

    // redo: next round should resolve
    const winP = waitFor(a, 'rps-result')
    a.emit('rps-submit', { choice: 'paper' })
    b.emit('rps-submit', { choice: 'rock' })
    const win = await winP
    expect(win.result).toBe('win')
    expect(win.winnerUserId).toBe('cap-a')
    expect(win.round).toBe(2)
    a.close(); b.close(); admin.close()
  })

  it('timeout gives win to submitted captain', async () => {
    const a = await connectCaptain(captainAToken)
    const b = await connectCaptain(captainBToken)
    const admin = ioc(`${base}/veto/match-1`, { transports: ['websocket'], forceNew: true, auth: { token: adminToken } })
    await waitFor(admin, 'veto:state')
    const s1 = waitFor(a, 'veto:state')
    admin.emit('veto:start-rps')
    await s1

    const resultP = waitFor(a, 'rps-result')
    a.emit('rps-submit', { choice: 'rock' })
    // only A submitted; wait for timeout
    await new Promise(r => setTimeout(r, 60))
    const result = await resultP
    expect(result.result).toBe('win')
    expect(result.winnerUserId).toBe('cap-a')
    expect(result.reason).toBe('timeout')

    a.close(); b.close(); admin.close()
  })
})
