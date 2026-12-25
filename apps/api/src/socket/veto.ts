import type { Server, Socket } from 'socket.io'
import { prisma } from '../lib/prisma'
import { verifyAccessToken } from '../lib/jwt'

export type VetoState = 'WAITING' | 'RPS' | 'BAN_PICK' | 'COMPLETED'
export type RpsChoice = 'rock' | 'paper' | 'scissors'
export type BanPickActionType = 'BAN' | 'PICK'
export type TeamSlot = 'A' | 'B'

export const VALORANT_MAPS = ['Ascent', 'Bind', 'Haven', 'Icebox', 'Lotus', 'Pearl', 'Sunset', 'Abyss'] as const
export type ValorantMap = typeof VALORANT_MAPS[number]

export type BanPickStep = { team: TeamSlot; action: BanPickActionType }
export type BanPickLogEntry = { team: TeamSlot; action: BanPickActionType; map: string; timestamp: string; auto?: boolean }

export type VetoRoomState = {
  matchId: string
  state: VetoState
  vetoMethod: VetoMethod | null
  captains: { teamA?: string; teamB?: string }
  connected: Set<string>
  rps: {
    round: number
    submissions: Record<string, RpsChoice>
    timer?: ReturnType<typeof setTimeout>
    winner?: TeamSlot
  }
  banPick: {
    bestOf: 1 | 3 | 5
    firstTeam: TeamSlot
    seqIndex: number
    actions: BanPickLogEntry[]
    availableMaps: string[]
    selectedMaps: string[]
    timer?: ReturnType<typeof setTimeout>
    deadline?: number
  } | null
}

const rooms = new Map<string, VetoRoomState>()

export function getRoom(matchId: string) {
  return rooms.get(matchId)
}

export function resetVetoRooms() {
  for (const r of rooms.values()) {
    if (r.rps.timer) clearTimeout(r.rps.timer)
    if (r.banPick?.timer) clearTimeout(r.banPick.timer)
  }
  rooms.clear()
}

function roomFor(matchId: string): VetoRoomState {
  let room = rooms.get(matchId)
  if (!room) {
    room = { matchId, state: 'WAITING', vetoMethod: null, captains: {}, connected: new Set(), rps: { round: 1, submissions: {} }, banPick: null }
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
export let BAN_PICK_TIMEOUT_MS = 30000
export function setBanPickTimeoutMs(ms: number) { BAN_PICK_TIMEOUT_MS = ms }

export function getBanPickSequence(bestOf: 1 | 3 | 5): BanPickStep[] {
  if (bestOf === 1) {
    return [
      { team: 'A', action: 'BAN' },
      { team: 'B', action: 'BAN' },
      { team: 'A', action: 'BAN' },
      { team: 'B', action: 'BAN' },
      { team: 'A', action: 'PICK' },
    ]
  }
  if (bestOf === 3) {
    return [
      { team: 'A', action: 'BAN' },
      { team: 'B', action: 'BAN' },
      { team: 'A', action: 'PICK' },
      { team: 'B', action: 'PICK' },
      { team: 'A', action: 'BAN' },
      { team: 'B', action: 'BAN' },
      { team: 'A', action: 'PICK' }, // decider
    ]
  }
  // BO5 (8-map pool): 3 bans + 5 picks = 8 steps
  return [
    { team: 'A', action: 'BAN' },
    { team: 'B', action: 'BAN' },
    { team: 'A', action: 'PICK' },
    { team: 'B', action: 'PICK' },
    { team: 'A', action: 'BAN' },
    { team: 'B', action: 'PICK' },
    { team: 'A', action: 'PICK' },
    { team: 'B', action: 'PICK' },
  ]
}

function resolveTeamSlot(room: VetoRoomState, stepTeam: TeamSlot, firstTeam: TeamSlot): TeamSlot {
  if (firstTeam === 'A') return stepTeam
  return stepTeam === 'A' ? 'B' : 'A'
}

function captainIdForSlot(room: VetoRoomState, slot: TeamSlot) {
  return slot === 'A' ? room.captains.teamA : room.captains.teamB
}

function slotForCaptain(room: VetoRoomState, userId: string): TeamSlot | null {
  if (room.captains.teamA === userId) return 'A'
  if (room.captains.teamB === userId) return 'B'
  return null
}

export function banPickStatePayload(room: VetoRoomState) {
  const bp = room.banPick
  if (!bp) return null
  const seq = getBanPickSequence(bp.bestOf)
  const step = seq[bp.seqIndex]
  const activeSlot = step ? resolveTeamSlot(room, step.team, bp.firstTeam) : null
  return {
    matchId: room.matchId,
    state: room.state,
    bestOf: bp.bestOf,
    firstTeam: bp.firstTeam,
    seqIndex: bp.seqIndex,
    step: step ? { team: activeSlot, action: step.action, index: bp.seqIndex } : null,
    availableMaps: bp.availableMaps,
    selectedMaps: bp.selectedMaps,
    actions: bp.actions,
    deadline: bp.deadline ?? null,
    timeoutMs: BAN_PICK_TIMEOUT_MS,
  }
}

async function persistVetoResult(matchId: string, bp: NonNullable<VetoRoomState['banPick']>) {
  await prisma.matches.update({
    where: { id: matchId },
    data: {
      selected_maps: bp.selectedMaps as any,
      veto_log: bp.actions as any,
      status: 'LIVE' as any,
    },
  })
}

function scheduleBanPickTimer(room: VetoRoomState, emit: (event: string, payload: unknown) => void) {
  const bp = room.banPick
  if (!bp) return
  if (bp.timer) clearTimeout(bp.timer)
  bp.deadline = Date.now() + BAN_PICK_TIMEOUT_MS
  emit('ban-pick-timer', { matchId: room.matchId, deadline: bp.deadline, timeoutMs: BAN_PICK_TIMEOUT_MS, seqIndex: bp.seqIndex })
  bp.timer = setTimeout(() => {
    void autoBanPick(room, emit)
  }, BAN_PICK_TIMEOUT_MS)
}

function finalizeBanPick(room: VetoRoomState, emit: (event: string, payload: unknown) => void) {
  const bp = room.banPick
  if (!bp) return
  if (bp.timer) { clearTimeout(bp.timer); bp.timer = undefined }
  // BO1 needs 1 picked map; BO3 needs 3; BO5 needs 5. If sequence ended with only bans/picks count off, fill remaining from available.
  const need = bp.bestOf
  while (bp.selectedMaps.length < need && bp.availableMaps.length > 0) {
    bp.selectedMaps.push(bp.availableMaps.shift() as string)
  }
  transitionState(room, 'COMPLETED')
  emit('ban-pick-state', banPickStatePayload(room))
  emit('veto:state', { matchId: room.matchId, state: room.state })
  void persistVetoResult(room.matchId, bp).catch(() => undefined)
}

async function autoBanPick(room: VetoRoomState, emit: (event: string, payload: unknown) => void) {
  const bp = room.banPick
  if (!bp || room.state !== 'BAN_PICK') return
  const seq = getBanPickSequence(bp.bestOf)
  const step = seq[bp.seqIndex]
  if (!step) return finalizeBanPick(room, emit)
  const slot = resolveTeamSlot(room, step.team, bp.firstTeam)
  // auto: BAN -> remove first available; PICK -> pick first available
  const map = bp.availableMaps[0]
  if (!map) return finalizeBanPick(room, emit)
  applyBanPickAction(room, slot, step.action, map, emit, true)
}

function applyBanPickAction(room: VetoRoomState, slot: TeamSlot, action: BanPickActionType, map: string, emit: (event: string, payload: unknown) => void, auto = false) {
  const bp = room.banPick
  if (!bp || room.state !== 'BAN_PICK') return false
  const seq = getBanPickSequence(bp.bestOf)
  const step = seq[bp.seqIndex]
  if (!step) return false
  const expectedSlot = resolveTeamSlot(room, step.team, bp.firstTeam)
  if (slot !== expectedSlot || action !== step.action) return false
  if (!bp.availableMaps.includes(map)) return false

  bp.availableMaps = bp.availableMaps.filter((m) => m !== map)
  if (action === 'PICK') bp.selectedMaps.push(map)
  const entry: BanPickLogEntry = { team: slot, action, map, timestamp: new Date().toISOString(), ...(auto ? { auto: true } : {}) }
  bp.actions.push(entry)
  bp.seqIndex += 1
  emit('ban-pick-action', { matchId: room.matchId, ...entry, seqIndex: bp.seqIndex })

  const next = seq[bp.seqIndex]
  if (!next) {
    finalizeBanPick(room, emit)
    return true
  }
  // if decider step is PICK and only 1 map left and it's the last needed pick, we can still require action/timer for fairness? keep timer.
  emit('ban-pick-state', banPickStatePayload(room))
  scheduleBanPickTimer(room, emit)
  return true
}

export function startBanPick(room: VetoRoomState, bestOf: 1 | 3 | 5, firstTeam: TeamSlot, emit: (event: string, payload: unknown) => void) {
  if (!transitionState(room, 'BAN_PICK')) return false
  room.banPick = {
    bestOf,
    firstTeam,
    seqIndex: 0,
    actions: [],
    availableMaps: [...VALORANT_MAPS],
    selectedMaps: [],
  }
  emit('veto:state', { matchId: room.matchId, state: room.state })
  emit('ban-pick-state', banPickStatePayload(room))
  scheduleBanPickTimer(room, emit)
  return true
}

export function pickRandomizerMaps(pool: readonly string[], count: number, rnd: () => number = Math.random): string[] {
  const arr = [...pool]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr.slice(0, Math.max(0, Math.min(count, arr.length)))
}

export let RANDOMIZER_SPIN_MS = 3000
export function setRandomizerSpinMs(ms: number) { RANDOMIZER_SPIN_MS = ms }

export async function startRandomizer(room: VetoRoomState, bestOf: 1 | 3 | 5, emit: (event: string, payload: unknown) => void) {
  if (room.state !== 'WAITING' && room.state !== 'RPS') return false
  if (room.state === 'WAITING') transitionState(room, 'RPS')
  transitionState(room, 'BAN_PICK')
  const pool = [...VALORANT_MAPS]
  emit('randomizer-spin', { matchId: room.matchId, pool, count: bestOf, timeoutMs: RANDOMIZER_SPIN_MS })
  await new Promise((r) => setTimeout(r, RANDOMIZER_SPIN_MS))
  const selectedMaps = pickRandomizerMaps(pool, bestOf)
  room.banPick = {
    bestOf,
    firstTeam: room.rps.winner ?? 'A',
    seqIndex: getBanPickSequence(bestOf).length,
    actions: selectedMaps.map((map) => ({
      team: (room.rps.winner ?? 'A') as TeamSlot,
      action: 'PICK' as BanPickActionType,
      map,
      timestamp: new Date().toISOString(),
      auto: true,
    })),
    availableMaps: pool.filter((m) => !selectedMaps.includes(m)),
    selectedMaps,
  }
  transitionState(room, 'COMPLETED')
  emit('randomizer-result', { matchId: room.matchId, selectedMaps, count: bestOf })
  emit('veto:state', { matchId: room.matchId, state: room.state })
  try {
    await prisma.matches.update({
      where: { id: room.matchId },
      data: { selected_maps: selectedMaps as any, veto_log: room.banPick.actions as any, status: 'LIVE' as any },
    })
  } catch { /* ignore persist failure */ }
  return true
}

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
    room.rps.winner = a ? 'A' : 'B'
    if (room.rps.timer) { clearTimeout(room.rps.timer); room.rps.timer = undefined }
    emit('rps-result', {
      matchId: room.matchId,
      round: room.rps.round,
      result: 'win',
      winnerUserId,
      winnerSlot: room.rps.winner,
      reason: 'timeout',
      submissions: { ...(a ? { [aId]: a } : {}), ...(b ? { [bId]: b } : {}) },
    })
    emit('rps-winner', { matchId: room.matchId, winnerUserId, winnerSlot: room.rps.winner, round: room.rps.round })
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
  room.rps.winner = outcome === 1 ? 'A' : 'B'
  emit('rps-result', {
    matchId: room.matchId,
    round: room.rps.round,
    result: 'win',
    winnerUserId,
    winnerSlot: room.rps.winner,
    submissions: { [aId]: a, [bId]: b },
  })
  emit('rps-winner', { matchId: room.matchId, winnerUserId, winnerSlot: room.rps.winner, round: room.rps.round })
}

export function registerVetoHandlers(io: Server) {
  const veto = io.of(/^\/veto\/[a-z0-9-]+$/i)

  veto.use((socket, next) => {
    const accessCookie = socket.handshake.headers.cookie
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith('access_token='))
      ?.slice('access_token='.length)
    const raw = (socket.handshake.auth as { token?: string } | undefined)?.token
      || (typeof socket.handshake.headers.authorization === 'string'
        ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, '')
        : accessCookie)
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

    socket.on('veto:select-method', async (payload: { method?: string } = {}) => {
      if (user.role !== 'ADMIN' && user.userId !== room.captains.teamA && user.userId !== room.captains.teamB) return
      if (room.state !== 'WAITING') return
      const method = getVetoMethod(payload?.method)
      if (!method) return
      room.vetoMethod = method
      await persistVetoMethod(matchId, method)
      veto.to(matchId).emit('veto:method-selected', { matchId, method })
      if (method === 'RPS') {
        if (transitionState(room, 'RPS')) {
          room.rps.round = room.rps.round || 1
          room.rps.submissions = {}
          veto.to(matchId).emit('veto:state', { matchId, state: room.state })
          startRpsRound(room, (event, p) => veto.to(matchId).emit(event, p))
        }
      } else if (method === 'BAN_PICK') {
        const bestOf = await getBestOf(matchId)
        const firstTeam = room.rps.winner ?? 'A'
        startBanPick(room, bestOf, firstTeam, (event, p) => veto.to(matchId).emit(event, p))
      } else {
        await startRandomizer(room, await getBestOf(matchId), (event, p) => veto.to(matchId).emit(event, p))
      }
    })

    socket.on('veto:start-rps', () => {
      if (user.role !== 'ADMIN' && !room.connected.has(user.userId)) return
      if (transitionState(room, 'RPS')) {
        room.rps.round = room.rps.round || 1
        room.rps.submissions = {}
        void persistVetoMethod(matchId, room.vetoMethod || 'RPS')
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

    socket.on('veto:start-ban-pick', async (payload: { bestOf?: number; firstTeam?: TeamSlot } = {}) => {
      if (user.role !== 'ADMIN' && user.userId !== room.captains.teamA && user.userId !== room.captains.teamB) return
      if (room.state !== 'WAITING' && room.state !== 'RPS') return
      const bestOfRaw = payload?.bestOf
      const bestOf: 1 | 3 | 5 | undefined = (bestOfRaw === 1 || bestOfRaw === 3 || bestOfRaw === 5) ? bestOfRaw : undefined
      let resolvedBestOf: 1 | 3 | 5
      if (bestOf) {
        resolvedBestOf = bestOf
      } else {
        const m = await prisma.matches.findUnique({ where: { id: matchId }, select: { best_of: true } })
        resolvedBestOf = m?.best_of === 3 ? 3 : m?.best_of === 5 ? 5 : 1
      }
      const ft = payload?.firstTeam
      const firstTeam: TeamSlot = ft === 'A' || ft === 'B' ? ft : (room.rps.winner ?? 'A')
      startBanPick(room, resolvedBestOf, firstTeam, (event, p) => veto.to(matchId).emit(event, p))
    })

    socket.on('ban-pick-action', (payload: { action?: string; map?: string }) => {
      if (room.state !== 'BAN_PICK' || !room.banPick) return
      const slot = slotForCaptain(room, user.userId)
      if (!slot) return
      const action = payload?.action === 'BAN' || payload?.action === 'PICK' ? payload.action : null
      const map = typeof payload?.map === 'string' ? payload.map : null
      if (!action || !map) return
      applyBanPickAction(room, slot, action, map, (event, p) => veto.to(matchId).emit(event, p), false)
    })

    socket.on('veto:start-randomizer', async (payload: { bestOf?: number } = {}) => {
      if (user.role !== 'ADMIN' && user.userId !== room.captains.teamA && user.userId !== room.captains.teamB) return
      if (room.state === 'COMPLETED') return
      const bestOfRaw = payload?.bestOf
      let resolvedBestOf: 1 | 3 | 5
      if (bestOfRaw === 1 || bestOfRaw === 3 || bestOfRaw === 5) resolvedBestOf = bestOfRaw
      else {
        const m = await prisma.matches.findUnique({ where: { id: matchId }, select: { best_of: true } })
        resolvedBestOf = m?.best_of === 3 ? 3 : m?.best_of === 5 ? 5 : 1
      }
      await startRandomizer(room, resolvedBestOf, (event, p) => veto.to(matchId).emit(event, p))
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

export type VetoMethod = 'RPS' | 'BAN_PICK' | 'RANDOMIZER'
export function getVetoMethod(v: string | null | undefined): VetoMethod | null {
  return v === 'RPS' || v === 'BAN_PICK' || v === 'RANDOMIZER' ? v : null
}
export async function persistVetoMethod(matchId: string, method: VetoMethod) {
  try {
    await prisma.matches.update({ where: { id: matchId }, data: { veto_method: method as any } })
  } catch { /* ignore */ }
}

export function startRpsRoundWrapped(room: VetoRoomState, emit: (e: string, p: unknown) => void) {
  startRpsRound(room, emit)
}

export function getBestOf(matchId: string): Promise<1 | 3 | 5> {
  return prisma.matches.findUnique({ where: { id: matchId }, select: { best_of: true } })
    .then((m: any) => (m?.best_of === 3 ? 3 : m?.best_of === 5 ? 5 : 1))
}
