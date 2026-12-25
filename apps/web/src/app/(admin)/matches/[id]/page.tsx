'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ProtectedRoute } from '../../../../components/ProtectedRoute'
import { useAuth } from '../../../../context/AuthContext'
import { api, MatchDetail } from '../../../../lib/api'

type VetoEntry = { team?: string; action?: string; map?: string; timestamp?: string; bracket?: string }

function asVetoLog(v: unknown): VetoEntry[] {
  if (Array.isArray(v)) return v as VetoEntry[]
  return []
}

function ScoreEntryForm({ match, onSaved }: { match: MatchDetail; onSaved: () => void }) {
  const bo = match.best_of || 1
  const maps = Math.max(1, bo)
  const [mapScores, setMapScores] = useState<Array<{ a: number; b: number }>>(
    Array.from({ length: maps }, () => ({ a: 0, b: 0 })),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const series = useMemo(() => {
    let a = 0
    let b = 0
    for (const m of mapScores) {
      if (m.a === m.b) continue
      if (m.a > m.b) a++
      else b++
    }
    return { a, b }
  }, [mapScores])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const body = bo === 1
        ? { team_a_score: mapScores[0].a, team_b_score: mapScores[0].b }
        : { team_a_score: series.a, team_b_score: series.b }
      await api.matches.submitScore(match.id, body)
      onSaved()
    } catch (err: any) {
      setError(err.message || 'Failed to submit score')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-lg border bg-white p-4">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">Score entry</h2>
        <p className="text-xs text-gray-500">Best of {bo}{bo > 1 ? ' · enter map scores, series score submitted' : ''}</p>
      </div>
      <div className="space-y-2">
        {mapScores.map((m, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="w-16 text-xs text-gray-500">Map {i + 1}</span>
            <input type="number" min={0} max={99} value={m.a} onChange={(e) => {
              const v = Number(e.target.value) || 0
              setMapScores((prev) => prev.map((x, j) => j === i ? { ...x, a: v } : x))
            }} className="w-20 rounded border px-2 py-1 text-sm" />
            <span className="text-xs text-gray-400">-</span>
            <input type="number" min={0} max={99} value={m.b} onChange={(e) => {
              const v = Number(e.target.value) || 0
              setMapScores((prev) => prev.map((x, j) => j === i ? { ...x, b: v } : x))
            }} className="w-20 rounded border px-2 py-1 text-sm" />
          </div>
        ))}
      </div>
      {bo > 1 && (
        <p className="text-xs text-gray-600">Series: {series.a} - {series.b}</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving || match.status === 'COMPLETED'} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
        {saving ? 'Saving...' : match.status === 'COMPLETED' ? 'Completed' : 'Submit score'}
      </button>
    </form>
  )
}

export default function MatchDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        const res = await api.matches.get(params.id)
        if (cancelled) return
        if (res.success) setMatch(res.data)
        else setError('Match not found')
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Failed to load match')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [params.id, reloadKey])

  const load = () => setReloadKey((k) => k + 1)

  if (!user || user.role !== 'ADMIN') {
    router.replace('/dashboard')
    return null
  }

  const vetoLog = asVetoLog(match?.veto_log)
  const roster = (team: MatchDetail['team_a']) => team?.members ?? []

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <header className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Match detail</h1>
              {match && <p className="text-sm text-gray-500">R{match.round_number} · M{match.match_order} · {match.status} · BO{match.best_of}</p>}
            </div>
            {match && (
              <div className="flex gap-2">
                <button onClick={() => router.push(`/matches/${match.id}/veto`)} className="rounded-md border bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">Veto</button>
                <button onClick={() => router.push(`/matches/${match.id}/ocr`)} className="rounded-md border bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">OCR</button>
              </div>
            )}
          </header>

          {error && <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {loading && <p className="text-sm text-gray-500">Loading...</p>}

          {match && (
            <>
              <section className="rounded-lg border bg-white p-4">
                <div className="grid grid-cols-3 items-center gap-4 text-center">
                  <div>
                    <p className="text-xs uppercase text-gray-500">Team A</p>
                    <p className="text-lg font-semibold text-gray-900">{match.team_a?.name ?? 'TBD'}</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-gray-900">{match.team_a_score ?? '-'} : {match.team_b_score ?? '-'}</p>
                    <p className="text-xs text-gray-500">{match.winner_id ? `Winner: ${match.winner_id === match.team_a_id ? (match.team_a?.name ?? 'A') : (match.team_b?.name ?? 'B')}` : 'No winner yet'}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase text-gray-500">Team B</p>
                    <p className="text-lg font-semibold text-gray-900">{match.team_b?.name ?? 'TBD'}</p>
                  </div>
                </div>
              </section>

              {match.status !== 'COMPLETED' && <ScoreEntryForm match={match} onSaved={load} />}

              <section className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border bg-white p-4">
                  <h2 className="mb-2 text-sm font-semibold text-gray-900">Team A roster</h2>
                  <ul className="space-y-1 text-sm text-gray-700">
                    {roster(match.team_a).length === 0 && <li className="text-gray-400">No roster</li>}
                    {roster(match.team_a).map((m) => (
                      <li key={m.user.id}>{m.user.riot_id} <span className="text-gray-400">({m.user.current_rank})</span></li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border bg-white p-4">
                  <h2 className="mb-2 text-sm font-semibold text-gray-900">Team B roster</h2>
                  <ul className="space-y-1 text-sm text-gray-700">
                    {roster(match.team_b).length === 0 && <li className="text-gray-400">No roster</li>}
                    {roster(match.team_b).map((m) => (
                      <li key={m.user.id}>{m.user.riot_id} <span className="text-gray-400">({m.user.current_rank})</span></li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="rounded-lg border bg-white p-4">
                <h2 className="mb-2 text-sm font-semibold text-gray-900">Veto log</h2>
                {vetoLog.length === 0 ? (
                  <p className="text-sm text-gray-400">No veto actions.</p>
                ) : (
                  <ul className="space-y-1 text-sm text-gray-700">
                    {vetoLog.map((v, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-gray-400">{i + 1}.</span>
                        <span>{v.team ?? '-'} {v.action ?? '-'} {v.map ?? ''}</span>
                        {v.timestamp && <span className="text-gray-400">{new Date(v.timestamp).toLocaleString()}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs text-gray-500">Raw</summary>
                  <pre className="mt-2 overflow-auto rounded bg-gray-50 p-2 text-xs text-gray-600">{JSON.stringify(match.veto_log, null, 2)}</pre>
                </details>
              </section>
            </>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}
