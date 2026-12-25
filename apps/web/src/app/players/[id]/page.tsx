'use client'

import { useEffect, useState } from 'react'
import { api, PlayerMatchHistoryItem, PlayerStatsResponse } from '../../../lib/api'
import { AgentPerformance } from '../../../components/players/AgentPerformance'
import { PlayerMatchHistory } from '../../../components/players/PlayerMatchHistory'

function StatCard({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      {note ? <p className="mt-1 text-xs text-slate-500">{note}</p> : null}
    </div>
  )
}

export default function PlayerProfilePage({ params }: { params: { id: string } }) {
  const [stats, setStats] = useState<PlayerStatsResponse | null>(null)
  const [matches, setMatches] = useState<PlayerMatchHistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        const [statsRes, matchesRes] = await Promise.all([
          api.players.getStats(params.id),
          api.players.getMatches(params.id),
        ])
        setStats(statsRes.data)
        setMatches(matchesRes.data)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load player profile')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [params.id])

  if (loading) {
    return <main className="min-h-screen bg-slate-50 p-8 text-sm text-slate-500">Loading player profile...</main>
  }

  if (error || !stats) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-5xl space-y-4">
          <p className="text-sm text-red-600" role="alert">{error || 'Player not found'}</p>
          <a href="/tournaments" className="text-sm text-blue-700 hover:underline">← Back to tournaments</a>
        </div>
      </main>
    )
  }

  const { player, totals, per_agent } = stats
  const winPct = (totals.win_rate * 100).toFixed(0)

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Player profile</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{player.username}</h1>
            <p className="mt-1 text-sm text-slate-600">{player.riot_id}</p>
          </div>
          <div className="rounded-md border border-slate-200 bg-white px-4 py-3">
            <p className="text-xs uppercase tracking-wider text-slate-500">Current rank</p>
            <p className="mt-1 text-sm font-medium text-slate-900">{player.current_rank.replace(/_/g, ' ')}</p>
            <p className="text-xs text-slate-500">Weight {player.rank_weight}</p>
          </div>
        </div>

        <section aria-label="Career totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Maps played" value={String(totals.maps_played)} note={`${totals.wins}W - ${totals.losses}L`} />
          <StatCard label="Win rate" value={`${winPct}%`} note="Decided maps only" />
          <StatCard label="Average ACS" value={totals.avg_acs.toFixed(1)} note={`MVP ${totals.avg_mvp_score.toFixed(2)}`} />
          <StatCard label="KDA" value={totals.avg_kda.toFixed(2)} note={`${totals.total_kills}/${totals.total_deaths}/${totals.total_assists}`} />
        </section>

        <AgentPerformance agents={per_agent} />
        <PlayerMatchHistory matches={matches} />
      </div>
    </main>
  )
}
