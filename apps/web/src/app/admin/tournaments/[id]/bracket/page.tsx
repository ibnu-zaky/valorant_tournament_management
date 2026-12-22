'use client'

import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { useAuth } from '../../../../../context/AuthContext'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, Tournament, Match } from '../../../../../lib/api'
import { KnockoutBracket } from '../../../../../components/bracket/KnockoutBracket'

export default function BracketPage({ params }: { params: { id: string } }) {
  const { user } = useAuth()
  const router = useRouter()
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [bracketMatches, setBracketMatches] = useState<Match[]>([])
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
        const bRes = await api.bracket.get(params.id)
        if (bRes.success && bRes.data) {
          const matches = bRes.data.matches
          setBracketMatches(matches)
          if (matches.length > 0) setGenerated(true)
        }
      } catch {
        // bracket may not be generated yet; ignore
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params.id])

  const handleGenerate = async () => {
    try {
      const res = await api.bracket.generate(params.id)
      if (res.success) {
        setGenerated(true)
        // reload bracket data
        const bRes = await api.bracket.get(params.id)
        if (bRes.success && bRes.data) {
          setBracketMatches(bRes.data.matches)
          setGenerated(bRes.data.matches.length > 0)
        }
      }
    } catch (e: any) {
      setError(e.message || 'Failed to generate bracket')
    }
  }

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
                Bracket{': '}{tournament.title}
              </h1>
              <p className="text-sm text-gray-500">
                Format: {tournament.format.replace(/_/g, ' ')} · Status: {tournament.status}
              </p>
            </div>
            {generated ? null : (
              <button
                onClick={handleGenerate}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Generate bracket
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
          ) : generated && bracketMatches.length > 0 ? (
            <div className="space-y-6">
              <KnockoutBracket
                tournament={tournament}
                matches={bracketMatches}
                onScoreSubmit={(matchId, scores) => {
                  api.matches.submitScore(matchId, scores).catch(() => alert('Failed to submit score'))
                }}
              />
            </div>
          ) : (
            <p className="text-sm text-gray-500">Bracket not generated yet. Click &quot;Generate bracket&quot; to create the bracket.</p>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}
