'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { createVetoSocket } from '../../lib/socket'

type RpsChoice = 'rock' | 'paper' | 'scissors'
type VetoState = 'WAITING' | 'RPS' | 'BAN_PICK' | 'COMPLETED'

type RpsResult = {
  matchId: string
  round: number
  result: 'win' | 'tie'
  winnerUserId?: string
  reason?: string
  submissions: Record<string, RpsChoice>
}

type Props = {
  matchId: string
  userId: string
  isCaptain: boolean
  isAdmin?: boolean
  token?: string
}

const CHOICES: { key: RpsChoice; label: string; beats: RpsChoice }[] = [
  { key: 'rock', label: 'Rock', beats: 'scissors' },
  { key: 'paper', label: 'Paper', beats: 'rock' },
  { key: 'scissors', label: 'Scissors', beats: 'paper' },
]

export function RPSGame({ matchId, userId, isCaptain, isAdmin, token }: Props) {
  const socketRef = useRef<Socket | null>(null)
  const [connected, setConnected] = useState(false)
  const [vetoState, setVetoState] = useState<VetoState>('WAITING')
  const [round, setRound] = useState(1)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [selected, setSelected] = useState<RpsChoice | null>(null)
  const [submitted, setSubmitted] = useState<RpsChoice | null>(null)
  const [result, setResult] = useState<RpsResult | null>(null)
  const [winnerUserId, setWinnerUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const socket = createVetoSocket(matchId, token)
    socketRef.current = socket

    socket.on('connect', () => { setConnected(true); setError(null) })
    socket.on('disconnect', () => setConnected(false))
    socket.on('connect_error', (err) => setError(err.message))
    socket.on('veto:error', (p: { message?: string }) => setError(p.message ?? 'Veto error'))
    socket.on('veto:state', (p: { state: VetoState }) => setVetoState(p.state))
    socket.on('rps-round', (p: { round: number; timeoutMs: number }) => {
      setRound(p.round)
      setDeadline(Date.now() + p.timeoutMs)
      setSelected(null)
      setSubmitted(null)
      setResult(null)
    })
    socket.on('rps-result', (p: RpsResult) => {
      setResult(p)
      setDeadline(null)
      if (p.submissions[userId]) setSubmitted(p.submissions[userId])
    })
    socket.on('rps-winner', (p: { winnerUserId: string }) => setWinnerUserId(p.winnerUserId))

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

  const canSubmit = connected && vetoState === 'RPS' && isCaptain && !submitted && !winnerUserId
  const canStart = connected && isAdmin && vetoState === 'WAITING'

  const submit = (choice: RpsChoice) => {
    if (!canSubmit) return
    setSelected(choice)
    setSubmitted(choice)
    socketRef.current?.emit('rps-submit', { choice })
  }

  const start = () => { socketRef.current?.emit('veto:start-rps') }

  return (
    <div className="mx-auto max-w-2xl space-y-6 rounded-xl border bg-white p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Rock Paper Scissors</h2>
          <p className="text-xs text-gray-500">Round {round} · {connected ? 'connected' : 'disconnected'} · {vetoState}</p>
        </div>
        {secondsLeft !== null && (
          <div className={`flex h-14 w-14 items-center justify-center rounded-full border-2 text-xl font-bold tabular-nums ${secondsLeft <= 3 ? 'border-red-500 text-red-600 animate-pulse' : 'border-gray-300 text-gray-800'}`}>
            {secondsLeft}
          </div>
        )}
      </div>

      {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {canStart && (
        <button onClick={start} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
          Start RPS
        </button>
      )}

      <div className="grid grid-cols-3 gap-4">
        {CHOICES.map((c) => {
          const isSelected = selected === c.key
          const isSubmitted = submitted === c.key
          const revealed = result?.submissions[userId] === c.key
          return (
            <button
              key={c.key}
              type="button"
              disabled={!canSubmit}
              onClick={() => submit(c.key)}
              className={[
                'rounded-xl border-2 p-6 text-center transition duration-200',
                canSubmit ? 'cursor-pointer hover:-translate-y-1 hover:border-blue-400 hover:shadow-md' : 'cursor-default',
                isSelected ? 'scale-105 border-blue-600 bg-blue-50 shadow-lg' : 'border-gray-200 bg-gray-50',
                isSubmitted ? 'ring-2 ring-blue-300' : '',
                revealed && result?.result === 'win' && winnerUserId === userId ? 'border-green-500 bg-green-50' : '',
                revealed && result?.result === 'win' && winnerUserId !== userId ? 'border-red-300 bg-red-50' : '',
                revealed && result?.result === 'tie' ? 'border-amber-400 bg-amber-50' : '',
              ].join(' ')}
            >
              <div className={`text-3xl font-bold ${isSelected ? 'text-blue-700' : 'text-gray-700'}`}>
                {c.label[0]}
              </div>
              <div className="mt-2 text-sm font-medium text-gray-800">{c.label}</div>
              <div className="mt-1 text-[10px] uppercase tracking-wide text-gray-400">beats {c.beats}</div>
            </button>
          )
        })}
      </div>

      <div className="min-h-12 text-sm">
        {vetoState === 'WAITING' && <p className="text-gray-500">Waiting for admin to start RPS.</p>}
        {vetoState === 'RPS' && !submitted && isCaptain && <p className="text-gray-700">Pick your move. Both captains submit at once.</p>}
        {vetoState === 'RPS' && submitted && !result && <p className="text-blue-700">Submitted <span className="font-semibold">{submitted}</span>. Waiting for opponent...</p>}
        {!isCaptain && vetoState === 'RPS' && !result && <p className="text-gray-500">Captains are choosing...</p>}
        {result && result.result === 'tie' && (
          <p className="font-medium text-amber-700">Tie. Redo round {round + 1}.</p>
        )}
        {result && result.result === 'win' && (
          <div className="space-y-1">
            <p className={`font-semibold ${winnerUserId === userId ? 'text-green-700' : 'text-gray-800'}`}>
              {winnerUserId === userId ? 'You won the RPS.' : `Winner: ${winnerUserId}`}
              {result.reason === 'timeout' ? ' (timeout)' : ''}
            </p>
            <p className="text-xs text-gray-500">
              Submissions: {Object.entries(result.submissions).map(([id, c]) => `${id === userId ? 'you' : id.slice(0, 8)}=${c}`).join(', ')}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}