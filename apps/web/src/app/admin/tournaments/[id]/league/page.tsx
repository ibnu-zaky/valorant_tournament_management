'use client'

import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { useAuth } from '../../../../../context/AuthContext'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, Tournament, Standing, Match } from '../../../../../lib/api'
import { LeagueStandingsTable } from '../../../../../components/league/LeagueStandingsTable'
import { LeagueScheduleGrid } from '../../../../../components/league/LeagueScheduleGrid'

export default function LeaguePage({ params }: { params: { id: string } }) {
  const { user } = useAuth()
  const router = useRouter()
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [standings, setStandings] = useState<Standing[]>([])
  const [matches, setMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [generated, setGenerated] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        const tRes = await api.tournaments.get(params.id)
        if (tRes.success && tRes.data) {
          setTournament(tRes.data)
        } else {
          setError('Tournament not found')
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load tournament')
      }
      try {
        const sRes = await api.league.standings(params.id)
        if (sRes.success && sRes.data) {
          setStandings(sRes.data)
        }
      } catch {
        // ignore
      }
      try {
        const mRes = await api.league.matches(params.id)
        if (mRes.success && mRes.data) {
          setMatches(mRes.data)
          if (mRes.data.length > 0) setGenerated(true)
        }
      } catch {
        // ignore
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params.id])

  if (!user || user.role !== 'ADMIN') {
    router.replace('/dashboard')
  }

  if (!tournament) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen p-8 text-sm text-red-600">Tournament not found</div>
      </ProtectedRoute>
    )
  }

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-6xl">
          <header className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                League: {tournament.title}
              </h1>
              <p className="text-sm text-gray-500">
                Format: {tournament.format.replace(/_/g, ' ')} · Status: {tournament.status}
              </p>
            </div>
            {generated ? null : (
              <button
                onClick={() => {
                  api.league.generate(params.id).then((res) => {
                    if (res.success) {
                      setGenerated(true)
                      api.league.standings(params.id).then((sRes) => {
                        if (sRes.success) setStandings(sRes.data || [])
                      })
                      api.league.matches(params.id).then((mRes) => {
                        if (mRes.success) setMatches(mRes.data || [])
                      })
                    }
                  }).catch(() => alert('Failed to generate league'))
                }}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Generate league
              </button>
            )}
          </header>

          {error && (
            <div className="rounded-md bg-red-50 p-4 text-red-700 text-sm mb-6">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : generated && matches.length > 0 ? (
            <div className="grid grid-cols-1 gap-6">
              <LeagueStandingsTable standings={standings} />
              <LeagueScheduleGrid matches={matches} />
            </div>
          ) : (
            <p className="text-sm text-gray-500">
              {generated ? 'League generated.' : 'League not generated yet. Click &quot;Generate league&quot; to create the league.'}
            </p>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}