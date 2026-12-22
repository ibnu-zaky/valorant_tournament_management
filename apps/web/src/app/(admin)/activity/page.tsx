'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '../../../components/ProtectedRoute'
import { useAuth } from '../../../context/AuthContext'
import { ActivityLog } from '../../../components/activity/ActivityLog'

export default function ActivityPage() {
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
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Activity log</h1>
              <p className="text-sm text-gray-500">Admin audit trail</p>
            </div>
            <a href="/admin/tournaments" className="text-sm text-blue-600 underline hover:text-blue-800">
              Tournaments
            </a>
          </header>
          <ActivityLog />
        </div>
      </main>
    </ProtectedRoute>
  )
}
