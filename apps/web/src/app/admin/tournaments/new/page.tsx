'use client'

import { ProtectedRoute } from '../../../../components/ProtectedRoute'
import { useAuth } from '../../../../context/AuthContext'
import { TournamentForm } from '../../../../components/TournamentForm'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

export default function NewTournamentPage() {
  const { user } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!user || user.role !== 'ADMIN') {
      router.replace('/dashboard')
    }
  }, [user, router])

  if (!user) return null

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-2xl space-y-6">
          <header>
            <h1 className="text-2xl font-bold text-gray-900">New tournament</h1>
            <a href="/admin/tournaments" className="text-sm text-blue-600 hover:underline">
              ← Back to tournaments
            </a>
          </header>
          <TournamentForm onSaved={() => router.push('/admin/tournaments')} />
        </div>
      </main>
    </ProtectedRoute>
  )
}
