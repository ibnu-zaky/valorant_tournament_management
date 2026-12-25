'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import type { Socket } from 'socket.io-client'
import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { useAuth } from '../../../../../context/AuthContext'
import { api, MatchDetail } from '../../../../../lib/api'
import { createVetoSocket } from '../../../../../lib/socket'
import { VetoMethodSelector, type VetoMethod } from '../../../../../components/veto/VetoMethodSelector'
import { RPSGame } from '../../../../../components/veto/RPSGame'
import { BanPickGame } from '../../../../../components/veto/BanPickGame'
import { RandomizerWheel } from '../../../../../components/veto/RandomizerWheel'

type VetoState = 'WAITING' | 'RPS' | 'BAN_PICK' | 'COMPLETED'

export default function MatchVetoPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const matchId = params.id
  const socketRef = useRef<Socket | null>(null)

  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [socketError, setSocketError] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [vetoState, setVetoState] = useState<VetoState>('WAITING')
  const [method, setMethod] = useState<VetoMethod | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        const res = await api.matches.get(matchId)
        if (cancelled) return
        if (res.success) {
          setMatch(res.data)
          const m = res.data.veto_method ?? null
          if (m === 'RPS' || m === 'BAN_PICK' || m === 'RANDOMIZER') setMethod(m)
        } else setError('Match not found')
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Failed to load match')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [matchId])

  useEffect(() => {
    if (!user || !matchId) return
    const socket = createVetoSocket(matchId)
    socketRef.current = socket
    socket.on('connect', () => { setConnected(true); setSocketError(null) })
    socket.on('disconnect', () => setConnected(false))
    socket.on('connect_error', (err) => setSocketError(err.message))
    socket.on('veto:error', (p: { message?: string }) => setSocketError(p.message ?? 'Veto error'))
    socket.on('veto:state', (p: { state: VetoState }) => setVetoState(p.state))
    socket.on('veto:method-selected', (p: { method?: VetoMethod }) => {
      if (p.method === 'RPS' || p.method === 'BAN_PICK' || p.method === 'RANDOMIZER') setMethod(p.method)
    })
    socket.connect()
    return () => { socket.disconnect(); socketRef.current = null }
  }, [matchId, user])

  const teamSlot = useMemo<'A' | 'B' | null>(() => {
    if (!user || !match) return null
    if (match.team_a?.captain_id === user.id) return 'A'
    if (match.team_b?.captain_id === user.id) return 'B'
    const inA = (match.team_a?.members ?? []).some((m) => m.user.id === user.id)
    const inB = (match.team_b?.members ?? []).some((m) => m.user.id === user.id)
    if (inA) return 'A'
    if (inB) return 'B'
    return null
  }, [user, match])

  const isCaptain = !!user && (
    match?.team_a?.captain_id === user.id
    || match?.team_b?.captain_id === user.id
    || teamSlot !== null
  )
  const canChooseMethod = !!user && (user.role === 'ADMIN' || isCaptain)

  const selectMethod = (m: VetoMethod) => {
    setError(null)
    socketRef.current?.emit('veto:select-method', { method: m })
  }

  if (!user) {
    router.replace('/login')
    return null
  }

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <header className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Map veto</h1>
              <p className="text-sm text-gray-500">
                Match {matchId.slice(0, 8)} · {connected ? 'connected' : 'disconnected'} · {vetoState}
                {method ? ` · ${method}` : ''}
              </p>
            </div>
            <button onClick={() => router.push(`/matches/${matchId}`)} className="rounded-md border bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Back to match
            </button>
          </header>

          {(error || socketError) && (
            <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error || socketError}</div>
          )}
          {loading && <p className="text-sm text-gray-500">Loading match...</p>}

          {match && (
            <>
              <section className="rounded-lg border bg-white p-4">
                <div className="grid grid-cols-3 items-center gap-4 text-center text-sm">
                  <div>
                    <p className="text-xs uppercase text-gray-500">Team A</p>
                    <p className="font-semibold text-gray-900">{match.team_a?.name ?? 'TBD'}</p>
                  </div>
                  <div className="text-gray-500">BO{match.best_of} · {match.status}</div>
                  <div>
                    <p className="text-xs uppercase text-gray-500">Team B</p>
                    <p className="font-semibold text-gray-900">{match.team_b?.name ?? 'TBD'}</p>
                  </div>
                </div>
              </section>

              {!method && vetoState === 'WAITING' && (
                <section className="rounded-lg border bg-white p-5">
                  <VetoMethodSelector value={method} onSelect={selectMethod} disabled={!canChooseMethod} />
                  {!canChooseMethod && <p className="mt-3 text-xs text-gray-500">Only captains/admin can choose method.</p>}
                </section>
              )}

              {method === 'RPS' && (
                <RPSGame matchId={matchId} userId={user.id} isCaptain={isCaptain} isAdmin={user.role === 'ADMIN'} />
              )}

              {method === 'BAN_PICK' && (
                <BanPickGame
                  matchId={matchId}
                  userId={user.id}
                  teamSlot={teamSlot}
                  isAdmin={user.role === 'ADMIN'}
                  bestOf={(match.best_of === 3 ? 3 : match.best_of === 5 ? 5 : 1) as 1 | 3 | 5}
                />
              )}

              {method === 'RANDOMIZER' && (
                <RandomizerWheel
                  matchId={matchId}
                  isAdmin={user.role === 'ADMIN'}
                  bestOf={(match.best_of === 3 ? 3 : match.best_of === 5 ? 5 : 1) as 1 | 3 | 5}
                />
              )}

              {method && vetoState === 'WAITING' && (
                <p className="text-xs text-gray-500">Method selected: {method}. Waiting for veto flow to start...</p>
              )}
            </>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}
