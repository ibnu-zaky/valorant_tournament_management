import http from 'http'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { Server } from 'socket.io'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'
import { registerVetoHandlers, resetVetoRooms, setRandomizerSpinMs, pickRandomizerMaps } from '../src/socket/veto'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    matches: { findUnique: jest.fn(), update: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

const adminToken = signAccessToken({ userId: 'admin-id', role: 'ADMIN' })
const captainAToken = signAccessToken({ userId: 'cap-a', role: 'PLAYER' })
const captainBToken = signAccessToken({ userId: 'cap-b', role: 'PLAYER' })

function waitFor(socket: Socket, event: string, timeoutMs = 1000) {
  return new Promise<any>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs)
    socket.once(event, (data: any) => { clearTimeout(t); resolve(data) })
  })
}

describe('veto Randomizer', () => {
  let httpServer: http.Server
  let io: Server
  let base: string

  beforeEach((done) => {
    jest.clearAllMocks()
    resetVetoRooms()
    setRandomizerSpinMs(40)
    ;(prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1', best_of: 3,
      team_a: { captain_id: 'cap-a' }, team_b: { captain_id: 'cap-b' },
    })
    ;(prisma.matches.update as jest.Mock).mockResolvedValue({ id: 'match-1' })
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

  async function connect(token: string) {
    const socket = ioc(`${base}/veto/match-1`, { transports: ['websocket'], forceNew: true, auth: { token } })
    await waitFor(socket, 'veto:state')
    return socket
  }

  it('picks correct map count per format (BO1/BO3/BO5)', () => {
    const pool = ['Ascent', 'Bind', 'Haven', 'Icebox', 'Lotus', 'Pearl', 'Sunset', 'Abyss']
    expect(pickRandomizerMaps(pool, 1)).toHaveLength(1)
    expect(pickRandomizerMaps(pool, 3)).toHaveLength(3)
    expect(pickRandomizerMaps(pool, 5)).toHaveLength(5)
  })

  it('never returns duplicates and only pool maps', () => {
    const pool = ['Ascent', 'Bind', 'Haven', 'Icebox', 'Lotus', 'Pearl', 'Sunset', 'Abyss']
    for (let i = 0; i < 200; i++) {
      for (const n of [1, 3, 5, 8]) {
        const maps = pickRandomizerMaps(pool, n)
        expect(maps).toHaveLength(n)
        expect(new Set(maps).size).toBe(n)
        for (const m of maps) expect(pool).toContain(m)
      }
    }
  })

  it('randomizer-spin + randomizer-result emits unique maps and persists LIVE', async () => {
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const admin = await connect(adminToken)

    const spinP = waitFor(a, 'randomizer-spin')
    const resultP = waitFor(a, 'randomizer-result')
    const stateP = waitFor(a, 'veto:state')
    admin.emit('veto:start-randomizer', { bestOf: 3 })

    const spin = await spinP
    expect(spin.matchId).toBe('match-1')
    expect(spin.pool).toHaveLength(8)
    expect(spin.count).toBe(3)
    expect(spin.timeoutMs).toBe(40)

    const result = await resultP
    expect(result.matchId).toBe('match-1')
    expect(result.selectedMaps).toHaveLength(3)
    expect(new Set(result.selectedMaps).size).toBe(3)
    result.selectedMaps.forEach((m: string) => expect(spin.pool).toContain(m))

    const st = await stateP
    expect(st.state).toBe('COMPLETED')

    await new Promise(r => setTimeout(r, 20))
    const updateArg = (prisma.matches.update as jest.Mock).mock.calls[0][0]
    expect(updateArg.where).toEqual({ id: 'match-1' })
    expect(updateArg.data.selected_maps).toEqual(result.selectedMaps)
    expect(updateArg.data.status).toBe('LIVE')

    a.close(); b.close(); admin.close()
  })

  it('uses match.best_of from DB when payload omits bestOf', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1', best_of: 5,
      team_a: { captain_id: 'cap-a' }, team_b: { captain_id: 'cap-b' },
    })
    const a = await connect(captainAToken)
    const admin = await connect(adminToken)

    const resultP = waitFor(a, 'randomizer-result')
    admin.emit('veto:start-randomizer', {})
    const result = await resultP
    expect(result.selectedMaps).toHaveLength(5)
    expect(new Set(result.selectedMaps).size).toBe(5)

    a.close(); admin.close()
  })

  it('works from RPS state after winner', async () => {
    const a = await connect(captainAToken)
    const admin = await connect(adminToken)

    const rpsStateP = waitFor(a, 'veto:state')
    admin.emit('veto:start-rps')
    await rpsStateP

    const resultP = waitFor(a, 'randomizer-result')
    admin.emit('veto:start-randomizer', { bestOf: 1 })
    const result = await resultP
    expect(result.selectedMaps).toHaveLength(1)

    a.close(); admin.close()
  })
})
