'use client'

import { useEffect, useState } from 'react'
import { api, LeaderboardResponse, Tournament } from '../../../../lib/api'
import { MVPCard } from '../../../../components/leaderboard/MVPCard'
import { LeaderboardTable } from '../../../../components/leaderboard/LeaderboardTable'

export default function TournamentLeaderboardPage({ params }: { params: { id: string } }) {
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [board, setBoard] = useState<LeaderboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        const [tRes, lRes] = await Promise.all([
          api.tournaments.get(params.id),
          api.leaderboard.get(params.id),
        ])
        setTournament(tRes.data)
        setBoard(lRes.data)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load leaderboard')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params.id])

  if (loading) {
    return <main className="min-h-screen p-8 text-sm text-gray-500">Loading leaderboard...</main>
  }

  if (error || !board) {
    return (
      <main className="min-h-screen p-8">
        <div className="mx-auto max-w-5xl space-y-4">
          <p className="text-sm text-red-600" role="alert">{error || 'Leaderboard not found'}</p>
          <a href={`/tournaments/${params.id}`} className="text-sm text-blue-600 hover:underline">
            ← Back to tournament
          </a>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <a href={`/tournaments/${params.id}`} className="text-sm text-blue-600 hover:underline">
              ← Back to tournament
            </a>
            <h1 className="mt-2 text-2xl font-bold text-gray-900">
              Leaderboard{tournament ? `: ${tournament.title}` : ''}
            </h1>
            <p className="text-sm text-gray-500">Player stats aggregated across tournament matches.</p>
          </div>
        </div>

        <MVPCard mvp={board.tournament_mvp} />
        <LeaderboardTable
          topFraggers={board.top_fraggers}
          highestKda={board.highest_kda}
          mostFirstBloods={board.most_first_bloods}
          all={board.all}
        />
      </div>
    </main>
  )
}
