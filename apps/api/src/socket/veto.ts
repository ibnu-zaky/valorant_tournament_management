import type { Server, Socket } from 'socket.io'
import { prisma } from '../lib/prisma'
import { verifyAccessToken } from '../lib/jwt'

export type VetoState = 'WAITING' | 'RPS' | 'BAN_PICK' | 'COMPLETED'
export type RpsChoice = 'rock' | 'paper' | 'scissors'

export type VetoRoomState = {
  matchId: string
  state: VetoState
  captains: { teamA?: string; teamB?: string }
  connected: Set<string>
  rps: {
    round: number
    submissions: Record<string, RpsChoice>
    timer?: ReturnType<typeof setTimeout>
  }
}

const rooms = new Map<string, VetoRoomState>()

export function getRoom(matchId: string) {
  return rooms.get(matchId)
}

export function resetVetoRooms() {
  for (const r of rooms.values()) {
    if (r.rps.timer) clearTimeout(r.rps.timer)
  }
  rooms.clear()
}

function roomFor(matchId: string): VetoRoomState {
  let room = rooms.get(matchId)
  if (!room) {
    room = { matchId, state: 'WAITING', captains: {}, connected: new Set(), rps: { round: 1, submissions: {} } }
    rooms.set(matchId, room)
  }
  return room
}

export async function canJoinVeto(matchId: string, userId: string, role: string) {
  if (role === 'ADMIN') return true
  const match = await prisma.matches.findUnique({
    where: { id: matchId },
    include: {
      team_a: { select: { captain_id: true } },
      team_b: { select: { captain_id: true } },
    },
  })
  if (!match) return false
  return match.team_a?.captain_id === userId || match.team_b?.captain_id === userId
}

async function loadCaptains(matchId: string) {
  const match = await prisma.matches.findUnique({
    where: { id: matchId },
    include: {
      team_a: { select: { captain_id: true } },
      team_b: { select: { captain_id: true } },
    },
  })
  return { teamA: match?.team_a?.captain_id ?? undefined, teamB: match?.team_b?.captain_id ?? undefined }
}

export function transitionState(room: VetoRoomState, next: VetoState) {
  const order: VetoState[] = ['WAITING', 'RPS', 'BAN_PICK', 'COMPLETED']
  if (order.indexOf(next) <= order.indexOf(room.state)) return false
  room.state = next
  return true
}

function rpsWinner(a: RpsChoice, b: RpsChoice): 0 | 1 | 2 {
  if (a === b) return 0
  if ((a === 'rock' && b === 'scissors') || (a === 'scissors' && b === 'paper') || (a === 'paper' && b === 'rock')) return 1
  return 2
}

export let RPS_TIMEOUT_MS = 10000
export function setRpsTimeoutMs(ms: number) { RPS_TIMEOUT_MS = ms }

function startRpsRound(room: VetoRoomState, emit: (event: string, payload: unknown) => void) {
  if (room.rps.timer) clearTimeout(room.rps.timer)
  room.rps.submissions = {}
  emit('rps-round', { matchId: room.matchId, round: room.rps.round, timeoutMs: RPS_TIMEOUT_MS })
  room.rps.timer = setTimeout(() => {
    resolveRps(room, emit, true)
  }, RPS_TIMEOUT_MS)
}

function resolveRps(room: VetoRoomState, emit: (event: string, payload: unknown) => void, timedOut = false) {
  const aId = room.captains.teamA
  const bId = room.captains.teamB
  if (!aId || !bId) return
  const a = room.rps.submissions[aId]
  const b = room.rps.submissions[bId]
  if (!a && !b) {
    // no submissions on timeout: redo round, keep timer ticking by restarting
    if (timedOut) {
      room.rps.round += 1
      startRpsRound(room, emit)
    }
    return
  }
  if (timedOut && (!a || !b)) {
    const winnerUserId = a ? aId : bId
    if (room.rps.timer) { clearTimeout(room.rps.timer); room.rps.timer = undefined }
    emit('rps-result', {
      matchId: room.matchId,
      round: room.rps.round,
      result: 'win',
      winnerUserId,
      reason: 'timeout',
      submissions: { ...(a ? { [aId]: a } : {}), ...(b ? { [bId]: b } : {}) },
    })
    emit('rps-winner', { matchId: room.matchId, winnerUserId, round: room.rps.round })
    return
  }
  if (!a || !b) return // wait for other

  if (room.rps.timer) { clearTimeout(room.rps.timer); room.rps.timer = undefined }
  const outcome = rpsWinner(a, b)
  if (outcome === 0) {
    emit('rps-result', {
      matchId: room.matchId,
      round: room.rps.round,
      result: 'tie',
      submissions: { [aId]: a, [bId]: b },
    })
    room.rps.round += 1
    startRpsRound(room, emit)
    return
  }
  const winnerUserId = outcome === 1 ? aId : bId
  emit('rps-result', {
    matchId: room.matchId,
    round: room.rps.round,
    result: 'win',
    winnerUserId,
    submissions: { [aId]: a, [bId]: b },
  })
  emit('rps-winner', { matchId: room.matchId, winnerUserId, round: room.rps.round })
}

export function registerVetoHandlers(io: Server) {
  const veto = io.of(/^\/veto\/[a-z0-9-]+$/i)

  veto.use((socket, next) => {
    const raw = (socket.handshake.auth as { token?: string } | undefined)?.token
      || (typeof socket.handshake.headers.authorization === 'string'
        ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, '')
        : undefined)
    if (!raw) return next(new Error('Unauthorized'))
    const payload = verifyAccessToken(raw)
    if (!payload) return next(new Error('Unauthorized'))
    socket.data.user = payload
    next()
  })

  veto.on('connection', async (socket: Socket) => {
    const matchId = socket.nsp.name.replace('/veto/', '')
    const user = socket.data.user as { userId: string; role: string }
    const allowed = await canJoinVeto(matchId, user.userId, user.role)
    if (!allowed) {
      socket.emit('veto:error', { message: 'Forbidden' })
      socket.disconnect(true)
      return
    }

    const room = roomFor(matchId)
    if (!room.captains.teamA || !room.captains.teamB) {
      room.captains = await loadCaptains(matchId)
    }
    room.connected.add(user.userId)
    socket.join(matchId)
    socket.emit('veto:state', { matchId, state: room.state })
    socket.to(matchId).emit('veto:joined', { userId: user.userId })

    socket.on('veto:start-rps', () => {
      if (user.role !== 'ADMIN' && !room.connected.has(user.userId)) return
      if (transitionState(room, 'RPS')) {
        room.rps.round = room.rps.round || 1
        room.rps.submissions = {}
        veto.to(matchId).emit('veto:state', { matchId, state: room.state })
        startRpsRound(room, (event, payload) => veto.to(matchId).emit(event, payload))
      }
    })

    socket.on('rps-submit', (payload: { choice?: string }) => {
      if (room.state !== 'RPS') return
      const choice = payload?.choice
      if (choice !== 'rock' && choice !== 'paper' && choice !== 'scissors') return
      const isCaptain = user.userId === room.captains.teamA || user.userId === room.captains.teamB
      if (!isCaptain) return
      if (room.rps.submissions[user.userId]) return
      room.rps.submissions[user.userId] = choice
      const aId = room.captains.teamA
      const bId = room.captains.teamB
      if (aId && bId && room.rps.submissions[aId] && room.rps.submissions[bId]) {
        resolveRps(room, (event, p) => veto.to(matchId).emit(event, p), false)
      }
    })

    socket.on('veto:start-ban-pick', () => {
      if (user.role !== 'ADMIN') return
      if (transitionState(room, 'BAN_PICK')) {
        veto.to(matchId).emit('veto:state', { matchId, state: room.state })
      }
    })

    socket.on('veto:complete', () => {
      if (user.role !== 'ADMIN') return
      if (transitionState(room, 'COMPLETED')) {
        if (room.rps.timer) { clearTimeout(room.rps.timer); room.rps.timer = undefined }
        veto.to(matchId).emit('veto:state', { matchId, state: room.state })
      }
    })

    socket.on('disconnect', () => {
      room.connected.delete(user.userId)
      socket.to(matchId).emit('veto:left', { userId: user.userId })
    })
  })

  return veto
}
