import http from 'http'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { Server } from 'socket.io'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'
import { registerVetoHandlers, resetVetoRooms, setBanPickTimeoutMs, getBanPickSequence } from '../src/socket/veto'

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

function collect(socket: Socket, event: string) {
  const items: any[] = []
  const fn = (d: any) => items.push(d)
  socket.on(event, fn)
  return { items, stop: () => socket.off(event, fn) }
}

describe('veto ban/pick', () => {
  let httpServer: http.Server
  let io: Server
  let base: string

  beforeEach((done) => {
    jest.clearAllMocks()
    resetVetoRooms()
    ;(prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1',
      best_of: 1,
      team_a: { captain_id: 'cap-a' },
      team_b: { captain_id: 'cap-b' },
    })
    ;(prisma.matches.update as jest.Mock).mockResolvedValue({ id: 'match-1' })
    setBanPickTimeoutMs(40)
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

  it('BO1 sequence produces 5 actions and 1 selected map + veto_log structure', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1', best_of: 1,
      team_a: { captain_id: 'cap-a' }, team_b: { captain_id: 'cap-b' },
    })
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const admin = await connect(adminToken)
    const actions = collect(a, 'ban-pick-action')

    const stateP = waitFor(a, 'ban-pick-state')
    admin.emit('veto:start-ban-pick', { bestOf: 1, firstTeam: 'A' })
    const st = await stateP
    expect(st.bestOf).toBe(1)
    expect(st.step).toEqual({ team: 'A', action: 'BAN', index: 0 })
    expect(st.availableMaps).toHaveLength(8)

    // BO1: A ban, B ban, A ban, B ban, A pick
    const seq = [
      { s: a, action: 'BAN', map: 'Ascent' },
      { s: b, action: 'BAN', map: 'Bind' },
      { s: a, action: 'BAN', map: 'Haven' },
      { s: b, action: 'BAN', map: 'Icebox' },
      { s: a, action: 'PICK', map: 'Lotus' },
    ]
    for (const step of seq) {
      const p = waitFor(a, 'ban-pick-action')
      step.s.emit('ban-pick-action', { action: step.action, map: step.map })
      await p
    }

    // wait for completion/persist
    await new Promise(r => setTimeout(r, 30))
    expect(actions.items).toHaveLength(5)
    expect(actions.items[0]).toMatchObject({ team: 'A', action: 'BAN', map: 'Ascent' })
    expect(actions.items[4]).toMatchObject({ team: 'A', action: 'PICK', map: 'Lotus' })
    for (const it of actions.items) {
      expect(typeof it.timestamp).toBe('string')
      expect(it.matchId).toBe('match-1')
    }

    expect(prisma.matches.update).toHaveBeenCalled()
    const updateArg = (prisma.matches.update as jest.Mock).mock.calls[0][0]
    expect(updateArg.where).toEqual({ id: 'match-1' })
    expect(updateArg.data.selected_maps).toEqual(['Lotus'])
    expect(updateArg.data.status).toBe('LIVE')
    expect(updateArg.data.veto_log).toHaveLength(5)
    expect(updateArg.data.veto_log[4]).toMatchObject({ team: 'A', action: 'PICK', map: 'Lotus' })

    actions.stop()
    a.close(); b.close(); admin.close()
  })

  it('BO3 sequence produces 7 actions and 3 selected maps', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1', best_of: 3,
      team_a: { captain_id: 'cap-a' }, team_b: { captain_id: 'cap-b' },
    })
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const admin = await connect(adminToken)
    const actions = collect(a, 'ban-pick-action')

    const stateP = waitFor(a, 'ban-pick-state')
    admin.emit('veto:start-ban-pick', { bestOf: 3, firstTeam: 'A' })
    await stateP

    // A ban, B ban, A pick, B pick, A ban, B ban, A pick(decider)
    const seq = [
      { s: a, action: 'BAN', map: 'Ascent' },
      { s: b, action: 'BAN', map: 'Bind' },
      { s: a, action: 'PICK', map: 'Haven' },
      { s: b, action: 'PICK', map: 'Icebox' },
      { s: a, action: 'BAN', map: 'Lotus' },
      { s: b, action: 'BAN', map: 'Pearl' },
      { s: a, action: 'PICK', map: 'Sunset' },
    ]
    for (const step of seq) {
      const p = waitFor(a, 'ban-pick-action')
      step.s.emit('ban-pick-action', { action: step.action, map: step.map })
      await p
    }
    await new Promise(r => setTimeout(r, 30))

    expect(actions.items).toHaveLength(7)
    const updateArg = (prisma.matches.update as jest.Mock).mock.calls[0][0]
    expect(updateArg.data.selected_maps).toEqual(['Haven', 'Icebox', 'Sunset'])
    expect(updateArg.data.veto_log).toHaveLength(7)

    actions.stop()
    a.close(); b.close(); admin.close()
  })

  it('BO5 sequence produces 8 actions and 5 selected maps (8-map pool)', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1', best_of: 5,
      team_a: { captain_id: 'cap-a' }, team_b: { captain_id: 'cap-b' },
    })
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const admin = await connect(adminToken)
    const actions = collect(a, 'ban-pick-action')

    const stateP = waitFor(a, 'ban-pick-state')
    admin.emit('veto:start-ban-pick', { bestOf: 5, firstTeam: 'A' })
    await stateP

    // 3 bans + 5 picks = 8 maps
    const seq = [
      { s: a, action: 'BAN', map: 'Ascent' },
      { s: b, action: 'BAN', map: 'Bind' },
      { s: a, action: 'PICK', map: 'Haven' },
      { s: b, action: 'PICK', map: 'Icebox' },
      { s: a, action: 'BAN', map: 'Lotus' },
      { s: b, action: 'PICK', map: 'Pearl' },
      { s: a, action: 'PICK', map: 'Sunset' },
      { s: b, action: 'PICK', map: 'Abyss' },
    ]
    for (const step of seq) {
      const p = waitFor(a, 'ban-pick-action')
      step.s.emit('ban-pick-action', { action: step.action, map: step.map })
      await p
    }
    await new Promise(r => setTimeout(r, 30))

    const updateArg = (prisma.matches.update as jest.Mock).mock.calls[0][0]
    expect(updateArg.data.selected_maps).toEqual(['Haven', 'Icebox', 'Pearl', 'Sunset', 'Abyss'])
    expect(updateArg.data.veto_log).toHaveLength(8)
    expect(actions.items).toHaveLength(8)

    actions.stop()
    a.close(); b.close(); admin.close()
  })

  it('timeout auto-skips turn', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1', best_of: 1,
      team_a: { captain_id: 'cap-a' }, team_b: { captain_id: 'cap-b' },
    })
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const admin = await connect(adminToken)
    const actions = collect(a, 'ban-pick-action')

    const stateP = waitFor(a, 'ban-pick-state')
    admin.emit('veto:start-ban-pick', { bestOf: 1, firstTeam: 'A' })
    await stateP

    // don't act; wait for auto-skip (40ms timer)
    const auto = await waitFor(a, 'ban-pick-action', 500)
    expect(auto.auto).toBe(true)
    expect(auto.team).toBe('A')
    expect(auto.action).toBe('BAN')
    expect(typeof auto.map).toBe('string')

    actions.stop()
    a.close(); b.close(); admin.close()
  })
})

describe('getBanPickSequence', () => {
  it('returns expected lengths', () => {
    expect(getBanPickSequence(1)).toHaveLength(5)
    expect(getBanPickSequence(3)).toHaveLength(7)
    expect(getBanPickSequence(5)).toHaveLength(8)
  })
})
