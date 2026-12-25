import http from 'http'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { Server } from 'socket.io'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'
import { registerVetoHandlers, resetVetoRooms, setRpsTimeoutMs, setBanPickTimeoutMs, setRandomizerSpinMs } from '../src/socket/veto'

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

describe('veto method selection + integration', () => {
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
    setRpsTimeoutMs(40)
    setBanPickTimeoutMs(40)
    setRandomizerSpinMs(30)
    httpServer = http.createServer(app)
    io = new Server(httpServer, { cors: { origin: '*' } })
    registerVetoHandlers(io)
    httpServer.listen(0, () => {
      base = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`
      done()
    })
  })

  afterEach((done) => { io.close(); httpServer.close(done) })
  afterAll(async () => { await (prisma as any).$disconnect() })

  async function connect(token: string) {
    const socket = ioc(`${base}/veto/match-1`, { transports: ['websocket'], forceNew: true, auth: { token } })
    await waitFor(socket, 'veto:state')
    return socket
  }

  it('captain selects RPS method -> starts RPS and stores veto_method', async () => {
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const stateP = waitFor(a, 'veto:state')
    const roundP = waitFor(a, 'rps-round')
    a.emit('veto:select-method', { method: 'RPS' })
    const state = await stateP
    expect(state.state).toBe('RPS')
    await roundP
    // persisted method
    const calls = (prisma.matches.update as jest.Mock).mock.calls
    const methodCall = calls.find((c: any[]) => c[0]?.data?.veto_method === 'RPS')
    expect(methodCall).toBeTruthy()
    a.close(); b.close()
  })

  it('captain selects BAN_PICK method -> starts ban pick and stores veto_method', async () => {
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const bpP = waitFor(a, 'ban-pick-state')
    a.emit('veto:select-method', { method: 'BAN_PICK' })
    const st = await bpP
    expect(st.state).toBe('BAN_PICK')
    expect(st.step).toMatchObject({ action: 'BAN' })
    const methodCall = (prisma.matches.update as jest.Mock).mock.calls.find((c: any[]) => c[0]?.data?.veto_method === 'BAN_PICK')
    expect(methodCall).toBeTruthy()
    a.close(); b.close()
  })

  it('captain selects RANDOMIZER method -> runs randomizer, stores method + selected_maps + LIVE', async () => {
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const resultP = waitFor(a, 'randomizer-result')
    a.emit('veto:select-method', { method: 'RANDOMIZER' })
    const result = await resultP
    expect(result.selectedMaps.length).toBeGreaterThanOrEqual(1)
    await new Promise(r => setTimeout(r, 30))
    const calls = (prisma.matches.update as jest.Mock).mock.calls
    const methodCall = calls.find((c: any[]) => c[0]?.data?.veto_method === 'RANDOMIZER')
    expect(methodCall).toBeTruthy()
    const final = calls.find((c: any[]) => c[0]?.data?.status === 'LIVE')
    expect(final).toBeTruthy()
    expect(final[0].data.selected_maps).toEqual(result.selectedMaps)
    a.close(); b.close()
  })

  it('rejects select-method from stranger', async () => {
    const stranger = ioc(`${base}/veto/match-1`, { transports: ['websocket'], forceNew: true, auth: { token: signAccessToken({ userId: 'stranger', role: 'PLAYER' }) } })
    const err = await waitFor(stranger, 'veto:error')
    expect(err.message).toBe('Forbidden')
    stranger.close()
  })

  it('full BAN_PICK flow completes and persists selected_maps + LIVE', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      id: 'match-1', best_of: 1, team_a: { captain_id: 'cap-a' }, team_b: { captain_id: 'cap-b' },
    })
    const a = await connect(captainAToken)
    const b = await connect(captainBToken)
    const bpP = waitFor(a, 'ban-pick-state')
    a.emit('veto:select-method', { method: 'BAN_PICK' })
    await bpP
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
    await new Promise(r => setTimeout(r, 30))
    const updateArg = (prisma.matches.update as jest.Mock).mock.calls.find((c: any[]) => c[0]?.data?.status === 'LIVE')?.[0]
    expect(updateArg.data.selected_maps).toEqual(['Lotus'])
    expect(updateArg.data.status).toBe('LIVE')
    a.close(); b.close()
  })
})
