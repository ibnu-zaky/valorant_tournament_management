'use client'

import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { useAuth } from '../../../../../context/AuthContext'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, Tournament, Match } from '../../../../../lib/api'
import { GroupStage } from '../../../../../components/tournament/vct/GroupStage'
import { PlayoffBracket } from '../../../../../components/tournament/vct/PlayoffBracket'

export default function VctPage({ params }: { params: { id: string } }) {
  const { user } = useAuth()
  const router = useRouter()
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [matches, setMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [generated, setGenerated] = useState(false)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const tRes = await api.tournaments.get(params.id)
      if (tRes.success && tRes.data) {
        setTournament(tRes.data)
      } else {
        setError('Tournament not found')
        return
      }
      const bRes = await api.bracket.get(params.id)
      if (bRes.success && bRes.data) {
        setMatches(bRes.data.matches)
        setGenerated(bRes.data.matches.length > 0)
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load tournament')
    } finally {
      setLoading(false)
    }
  }, [params.id])

  useEffect(() => {
    load()
  }, [load])

  if (!user || user.role !== 'ADMIN') {
    router.replace('/dashboard')
  }

  if (!tournament) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen p-8 text-sm text-red-600">{error || 'Tournament not found'}</div>
      </ProtectedRoute>
    )
  }

  const handleGenerate = async () => {
    try {
      const res = await api.vct.generate(params.id)
      if (res.success) {
        setGenerated(true)
        await load()
      }
    } catch (e: any) {
      setError(e.message || 'Failed to generate VCT')
    }
  }

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-6xl">
          <header className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">VCT Hybrid: {tournament.title}</h1>
              <p className="text-sm text-gray-500">
                Format: {tournament.format.replace(/_/g, ' ')} · Status: {tournament.status}
              </p>
            </div>
            {!generated && (
              <button
                onClick={handleGenerate}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Generate VCT
              </button>
            )}
          </header>

          {error && <div className="rounded-md bg-red-50 p-4 text-red-700 text-sm mb-6">{error}</div>}

          {loading ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : generated && matches.length > 0 ? (
            <div className="space-y-8">
              <GroupStage matches={matches} />
              <PlayoffBracket matches={matches} onScoreSubmit={(matchId, scores) => {
                api.matches.submitScore(matchId, scores).then(() => load()).catch(() => alert('Failed to submit score'))
              }} />
            </div>
          ) : (
            <p className="text-sm text-gray-500">VCT not generated yet. Click &quot;Generate VCT&quot; to create groups and playoff.</p>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}
