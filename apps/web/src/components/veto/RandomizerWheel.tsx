'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { createVetoSocket } from '../../lib/socket'

type TeamSlot = 'A' | 'B'
type VetoState = 'WAITING' | 'RPS' | 'BAN_PICK' | 'COMPLETED'

type Props = {
  matchId: string
  userId?: string
  teamSlot?: TeamSlot | null
  isAdmin?: boolean
  bestOf?: 1 | 3 | 5
  token?: string
  onConfirm?: (maps: string[]) => void
}

const MAP_POOL = ['Ascent', 'Bind', 'Haven', 'Icebox', 'Lotus', 'Pearl', 'Sunset', 'Abyss']

export function RandomizerWheel({ matchId, isAdmin, bestOf = 1, token, onConfirm }: Props) {
  const socketRef = useRef<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [vetoState, setVetoState] = useState<VetoState>('WAITING')
  const [spinning, setSpinning] = useState(false)
  const [pool, setPool] = useState<string[]>(MAP_POOL)
  const [count, setCount] = useState<number>(bestOf)
  const [highlight, setHighlight] = useState(0)
  const [selectedMaps, setSelectedMaps] = useState<string[]>([])
  const [spinMs, setSpinMs] = useState(3000)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const socket = createVetoSocket(matchId, token)
    socketRef.current = socket
    socket.on('connect', () => { setConnected(true); setError(null) })
    socket.on('disconnect', () => setConnected(false))
    socket.on('connect_error', (err) => setError(err.message))
    socket.on('veto:error', (p: { message?: string }) => setError(p.message ?? 'Veto error'))
    socket.on('veto:state', (p: { state: VetoState }) => setVetoState(p.state))
    socket.on('randomizer-spin', (p: { pool: string[]; count: number; timeoutMs: number }) => {
      setPool(p.pool?.length ? p.pool : MAP_POOL)
      setCount(p.count || bestOf)
      setSpinMs(p.timeoutMs || 3000)
      setSelectedMaps([])
      setConfirmed(false)
      setSpinning(true)
    })
    socket.on('randomizer-result', (p: { selectedMaps: string[]; count: number }) => {
      setSelectedMaps(p.selectedMaps || [])
      setCount(p.count || p.selectedMaps?.length || bestOf)
      setSpinning(false)
      setVetoState('COMPLETED')
    })
    socket.connect()
    return () => {
      timers.current.forEach((t) => window.clearTimeout(t))
      socket.disconnect()
      socketRef.current = null
    }
  }, [matchId, token, bestOf])

  useEffect(() => {
    if (!spinning) return
    let i = 0
    setHighlight(0)
    const tick = () => {
      i += 1
      setHighlight(i % pool.length)
      const progress = Math.min(1, (i * 90) / Math.max(1, spinMs))
      const delay = 70 + progress * 220
      const id = window.setTimeout(tick, delay)
      timers.current.push(id)
    }
    const id = window.setTimeout(tick, 90)
    timers.current.push(id)
    return () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = [] }
  }, [spinning, pool, spinMs])

  useEffect(() => {
    if (spinning || selectedMaps.length === 0) return
    const idx = pool.indexOf(selectedMaps[0])
    if (idx >= 0) setHighlight(idx)
  }, [spinning, selectedMaps, pool])

  const canStart = connected && !!isAdmin && !spinning && vetoState !== 'COMPLETED'
  const reel = useMemo(() => {
    // show 3 cycles for visual wheel strip
    return [...pool, ...pool, ...pool]
  }, [pool])

  const start = () => {
    setError(null)
    socketRef.current?.emit('veto:start-randomizer', { bestOf })
  }

  const confirm = () => {
    setConfirmed(true)
    if (selectedMaps.length > 0) onConfirm?.(selectedMaps)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 rounded-xl border bg-white p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Randomizer</h2>
          <p className="text-xs text-gray-500">
            BO{count} · {connected ? 'connected' : 'disconnected'} · {spinning ? 'spinning' : vetoState.toLowerCase()}
          </p>
        </div>
        {spinning && (
          <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-400 text-xs font-bold uppercase tracking-wide text-amber-700 animate-pulse">
            Spin
          </div>
        )}
      </div>

      {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {canStart && (
        <button onClick={start} className="rounded-md bg-amber-500 px-4 py-2 text-sm font-medium text-white hover:bg-amber-600">
          Start Randomizer (BO{bestOf})
        </button>
      )}

      <div className="relative overflow-hidden rounded-lg border bg-gray-950 p-3">
        <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-1 -translate-x-1/2 bg-amber-400/80" />
        <div
          className="flex gap-2 transition-transform duration-150 ease-linear"
          style={{ transform: `translateX(calc(50% - ${(highlight + pool.length) * 112 + 48}px))` }}
        >
          {reel.map((map, i) => {
            const realIndex = i % pool.length
            const isActive = realIndex === highlight
            const isSelected = selectedMaps.includes(map)
            return (
              <div
                key={`${map}-${i}`}
                className={[
                  'flex h-24 w-24 shrink-0 items-center justify-center rounded-md border text-center text-xs font-semibold tracking-wide transition-all duration-150',
                  isActive && spinning ? 'scale-105 border-amber-400 bg-amber-500/20 text-amber-100 shadow-[0_0_0_1px_rgba(251,191,36,0.6)]' : '',
                  isSelected && !spinning ? 'border-green-400 bg-green-500/20 text-green-100' : '',
                  !isActive && !(isSelected && !spinning) ? 'border-gray-800 bg-gray-900 text-gray-300' : '',
                ].join(' ')}
              >
                {map}
              </div>
            )
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Map pool</h3>
          <div className="flex flex-wrap gap-2">
            {pool.map((m) => {
              const picked = selectedMaps.includes(m)
              return (
                <span key={m} className={`rounded-full px-2 py-1 text-xs ${picked ? 'bg-green-100 text-green-800 font-medium' : 'bg-gray-100 text-gray-600'}`}>
                  {m}
                </span>
              )
            })}
          </div>
        </div>
        <div className="rounded-lg border p-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Selected maps</h3>
          {selectedMaps.length === 0 ? (
            <p className="text-sm text-gray-400">{spinning ? 'Spinning...' : 'No maps selected yet.'}</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {selectedMaps.map((m, i) => (
                <li key={`${m}-${i}`} className="flex items-center gap-2">
                  <span className="w-4 text-xs text-gray-400">{i + 1}.</span>
                  <span className="font-medium text-gray-900">{m}</span>
                </li>
              ))}
            </ol>
          )}
          {selectedMaps.length > 0 && !spinning && (
            <div className="mt-3 flex items-center gap-3">
              <button
                onClick={confirm}
                disabled={confirmed}
                className={`rounded-md px-4 py-2 text-sm font-medium text-white ${confirmed ? 'bg-green-600' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                {confirmed ? 'Confirmed' : 'Confirm Maps'}
              </button>
              {confirmed && <span className="text-xs text-green-700">Maps committed.</span>}
            </div>
          )}
        </div>
      </div>

      {!isAdmin && vetoState !== 'COMPLETED' && (
        <p className="text-xs text-gray-500">Waiting for admin to start randomizer.</p>
      )}
    </div>
  )
}
