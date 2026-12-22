'use client'

import { useState, useEffect } from 'react'
import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { useAuth } from '../../../../../context/AuthContext'
import { TournamentForm } from '../../../../../components/TournamentForm'
import { useRouter } from 'next/navigation'
import { api, Tournament } from '../../../../../lib/api'

export default function EditTournamentPage({ params }: { params: { id: string } }) {
  const { user } = useAuth()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user || user.role !== 'ADMIN') {
      router.replace('/dashboard')
    }
  }, [user, router])

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        const res = await api.tournaments.get(params.id)
        if (res.success && res.data) {
          setTournament(res.data)
        } else {
          setError('Tournament not found')
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load tournament')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params.id])

  if (!user) return null

  if (loading) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen p-8 text-sm text-gray-500">Loading...</div>
      </ProtectedRoute>
    )
  }

  if (error) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen p-8 text-sm text-red-600">{error}</div>
      </ProtectedRoute>
    )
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
        <div className="mx-auto max-w-2xl space-y-6">
          <header>
            <h1 className="text-2xl font-bold text-gray-900">
              Edit tournament: {tournament.title}
            </h1>
            <a href="/admin/tournaments" className="text-sm text-blue-600 hover:underline">
              ← Back to tournaments
            </a>
          </header>
          <TournamentForm tournament={tournament} onSaved={() => router.push('/admin/tournaments')} />
        </div>
      </main>
    </ProtectedRoute>
  )
}
