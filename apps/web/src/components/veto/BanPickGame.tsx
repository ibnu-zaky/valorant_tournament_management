'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { createVetoSocket } from '../../lib/socket'
import { MapCard } from './MapCard'

type BanPickAction = 'BAN' | 'PICK'
type TeamSlot = 'A' | 'B'
type VetoState = 'WAITING' | 'RPS' | 'BAN_PICK' | 'COMPLETED'

type Step = { team: TeamSlot; action: BanPickAction; index: number }
type ActionEntry = { team: TeamSlot; action: BanPickAction; map: string; timestamp: string; auto?: boolean }

type BanPickStatePayload = {
  matchId: string
  state: VetoState
  bestOf: 1 | 3 | 5
  firstTeam: TeamSlot
  seqIndex: number
  step: Step | null
  availableMaps: string[]
  selectedMaps: string[]
  actions: ActionEntry[]
  deadline: number | null
  timeoutMs: number
}

type Props = {
  matchId: string
  userId: string
  teamSlot: TeamSlot | null
  isAdmin?: boolean
  bestOf?: 1 | 3 | 5
  token?: string
}

const MAP_POOL = ['Ascent', 'Bind', 'Haven', 'Icebox', 'Lotus', 'Pearl', 'Sunset', 'Abyss']

function slotLabel(slot: TeamSlot) {
  return slot === 'A' ? 'Team A' : 'Team B'
}

export function BanPickGame({ matchId, userId, teamSlot, isAdmin, bestOf = 1, token }: Props) {
  const socketRef = useRef<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [vetoState, setVetoState] = useState<VetoState>('WAITING')
  const [bp, setBp] = useState<BanPickStatePayload | null>(null)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState<string | null>(null)
  const [lastAction, setLastAction] = useState<ActionEntry | null>(null)

  useEffect(() => {
    const socket = createVetoSocket(matchId, token)
    socketRef.current = socket

    socket.on('connect', () => { setConnected(true); setError(null) })
    socket.on('disconnect', () => setConnected(false))
    socket.on('connect_error', (err) => setError(err.message))
    socket.on('veto:error', (p: { message?: string }) => setError(p.message ?? 'Veto error'))
    socket.on('veto:state', (p: { state: VetoState }) => setVetoState(p.state))
    socket.on('ban-pick-state', (p: BanPickStatePayload) => {
      setBp(p)
      setVetoState(p.state)
      setDeadline(p.deadline ?? null)
      setNow(Date.now())
    })
    socket.on('ban-pick-timer', (p: { deadline: number }) => {
      setDeadline(p.deadline)
      setNow(Date.now())
    })
    socket.on('ban-pick-action', (p: ActionEntry) => setLastAction(p))

    socket.connect()
    return () => { socket.disconnect(); socketRef.current = null }
  }, [matchId, token, userId])

  useEffect(() => {
    if (!deadline) return
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [deadline])

  const secondsLeft = useMemo(() => {
    if (!deadline) return null
    return Math.max(0, Math.ceil((deadline - now) / 1000))
  }, [deadline, now])

  const step = bp?.step ?? null
  const isMyTurn = !!step && !!teamSlot && step.team === teamSlot && vetoState === 'BAN_PICK'
  const available = new Set(bp?.availableMaps ?? MAP_POOL)
  const selected = new Set(bp?.selectedMaps ?? [])
  const bannedBy = new Map<string, TeamSlot>()
  for (const a of bp?.actions ?? []) {
    if (a.action === 'BAN') bannedBy.set(a.map, a.team)
  }
  const pickedBy = new Map<string, TeamSlot>()
  for (const a of bp?.actions ?? []) {
    if (a.action === 'PICK') pickedBy.set(a.map, a.team)
  }

  const canStart = connected && isAdmin && (vetoState === 'WAITING' || vetoState === 'RPS')

  const start = () => {
    socketRef.current?.emit('veto:start-ban-pick', { bestOf, firstTeam: 'A' })
  }

  const act = (map: string) => {
    if (!isMyTurn || !step || !available.has(map)) return
    socketRef.current?.emit('ban-pick-action', { action: step.action, map })
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 rounded-xl border bg-white p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">VCT Ban / Pick</h2>
          <p className="text-xs text-gray-500">
            BO{bp?.bestOf ?? bestOf} · {connected ? 'connected' : 'disconnected'} · {vetoState}
          </p>
        </div>
        {secondsLeft !== null && vetoState === 'BAN_PICK' && (
          <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 text-xl font-bold tabular-nums ${secondsLeft <= 5 ? 'border-red-500 text-red-600 animate-pulse' : 'border-gray-300 text-gray-800'}`}>
            {secondsLeft}
          </div>
        )}
      </div>

      {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {canStart && (
        <button onClick={start} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          Start Ban/Pick (BO{bestOf})
        </button>
      )}

      {vetoState === 'BAN_PICK' && step && (
        <div className={`rounded-md border p-3 text-sm ${isMyTurn ? 'border-blue-300 bg-blue-50 text-blue-900' : 'border-gray-200 bg-gray-50 text-gray-700'}`}>
          <span className="font-semibold">{slotLabel(step.team)}</span>
          {' '}turn to{' '}
          <span className={`font-bold ${step.action === 'BAN' ? 'text-red-700' : 'text-green-700'}`}>{step.action}</span>
          {isMyTurn ? ' — pick a map below.' : ' — waiting for captain.'}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {MAP_POOL.map((map) => {
          const isBanned = bannedBy.has(map)
          const isPicked = pickedBy.has(map)
          const status = isBanned ? 'banned' : isPicked ? 'picked' : 'available'
          const byTeam = (bannedBy.get(map) ?? pickedBy.get(map) ?? null) as TeamSlot | null
          return (
            <MapCard
              key={map}
              name={map}
              status={status}
              byTeam={byTeam}
              disabled={!isMyTurn || !available.has(map)}
              onClick={() => act(map)}
            />
          )
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border p-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Action log</h3>
          {(bp?.actions?.length ?? 0) === 0 ? (
            <p className="text-sm text-gray-400">No actions yet.</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {(bp?.actions ?? []).map((a, i) => (
                <li key={`${a.map}-${i}`} className="flex items-center gap-2">
                  <span className="w-4 text-xs text-gray-400">{i + 1}.</span>
                  <span className={`font-medium ${a.action === 'BAN' ? 'text-red-700' : 'text-green-700'}`}>{a.action}</span>
                  <span className="text-gray-800">{a.map}</span>
                  <span className="text-xs text-gray-400">({slotLabel(a.team)}{a.auto ? ', auto' : ''})</span>
                </li>
              ))}
            </ol>
          )}
          {lastAction && (
            <p className="mt-2 text-[11px] text-gray-400">Last: {lastAction.team} {lastAction.action} {lastAction.map}</p>
          )}
        </div>
        <div className="rounded-lg border p-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Selected maps</h3>
          {selected.size === 0 ? (
            <p className="text-sm text-gray-400">None yet.</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {(bp?.selectedMaps ?? []).map((m, i) => (
                <li key={`${m}-${i}`} className="flex items-center gap-2">
                  <span className="w-4 text-xs text-gray-400">{i + 1}.</span>
                  <span className="font-medium text-gray-800">{m}</span>
                </li>
              ))}
            </ol>
          )}
          {vetoState === 'COMPLETED' && (
            <p className="mt-3 rounded bg-green-50 p-2 text-sm font-medium text-green-700">Veto complete.</p>
          )}
        </div>
      </div>

      {!teamSlot && vetoState === 'BAN_PICK' && (
        <p className="text-xs text-gray-500">Spectator view (not a captain).</p>
      )}
    </div>
  )
}
