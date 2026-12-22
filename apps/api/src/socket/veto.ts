import type { Server, Socket } from 'socket.io'
import { prisma } from '../lib/prisma'
import { verifyAccessToken } from '../lib/jwt'

export type VetoState = 'WAITING' | 'RPS' | 'BAN_PICK' | 'COMPLETED'

export type VetoRoomState = {
  matchId: string
  state: VetoState
  captains: { teamA?: string; teamB?: string }
  connected: Set<string>
}

const rooms = new Map<string, VetoRoomState>()

export function getRoom(matchId: string) {
  return rooms.get(matchId)
}

export function resetVetoRooms() {
  rooms.clear()
}

function roomFor(matchId: string): VetoRoomState {
  let room = rooms.get(matchId)
  if (!room) {
    room = { matchId, state: 'WAITING', captains: {}, connected: new Set() }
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

export function transitionState(room: VetoRoomState, next: VetoState) {
  const order: VetoState[] = ['WAITING', 'RPS', 'BAN_PICK', 'COMPLETED']
  if (order.indexOf(next) <= order.indexOf(room.state)) return false
  room.state = next
  return true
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
    room.connected.add(user.userId)
    socket.join(matchId)
    socket.emit('veto:state', { matchId, state: room.state })
    socket.to(matchId).emit('veto:joined', { userId: user.userId })

    socket.on('veto:start-rps', () => {
      if (user.role !== 'ADMIN' && !room.connected.has(user.userId)) return
      if (transitionState(room, 'RPS')) {
        veto.to(matchId).emit('veto:state', { matchId, state: room.state })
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
