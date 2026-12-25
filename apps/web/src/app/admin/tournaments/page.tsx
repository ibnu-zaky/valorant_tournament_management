'use client'

import { ProtectedRoute } from '../../../components/ProtectedRoute'
import { useAuth } from '../../../context/AuthContext'
import { useEffect, useState } from 'react'
import { api, TournamentStatus, Tournament } from '../../../lib/api'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

const statusLabels: Record<TournamentStatus, { label: string; className: string }> = {
  OPEN: { label: 'Open', className: 'bg-green-100 text-green-800' },
  ONGOING: { label: 'Ongoing', className: 'bg-amber-100 text-amber-800' },
  COMPLETED: { label: 'Completed', className: 'bg-gray-100 text-gray-800' },
}

export default function AdminTournamentsPage() {
  const { user } = useAuth()
  const router = useRouter()
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [loading, setLoading] = useState(true)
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
        const res = await api.tournaments.list()
        if (res.success && res.data) {
          setTournaments(res.data)
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load tournaments')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  if (!user) return null

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="page-head">
            <div>
              <p className="home-eyebrow">Administrasi · kompetisi</p>
              <h1>Kelola turnamen</h1>
              <p className="page-subtitle">Atur format, pendaftaran, dan jalannya kompetisi.</p>
            </div>
            <Link href="/admin/tournaments/new" className="app-button">
              Buat turnamen <span aria-hidden="true">＋</span>
            </Link>
          </header>

          {error && (
            <div className="rounded-md bg-red-50 p-4 text-red-700 text-sm">
              {error}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-gray-500">Loading...</p>
          ) : tournaments.length === 0 ? (
            <div className="empty-state-card">
              <span className="empty-state-icon" aria-hidden="true">◎</span>
              <h2>Belum ada turnamen</h2>
              <p>Buat kompetisi pertama untuk mulai mengatur peserta dan jadwal.</p>
              <Link href="/admin/tournaments/new" className="app-button">Buat turnamen</Link>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-white">
              <table className="min-w-full">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <th className="p-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Title</th>
                    <th className="p-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Format</th>
                    <th className="p-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Registration mode</th>
                    <th className="p-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                    <th className="p-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created</th>
                    <th className="p-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tournaments.map((t) => (
                    <tr key={t.id} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="p-4 text-sm font-medium text-gray-900">{t.title}</td>
                      <td className="p-4 text-sm text-gray-500">{t.format.replace(/_/g, ' ')}</td>
                      <td className="p-4 text-sm text-gray-500">{t.registration_mode.replace(/_/g, ' ')}</td>
                      <td className="p-4">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusLabels[t.status].className}`}>
                          {statusLabels[t.status].label}
                        </span>
                      </td>
                      <td className="p-4 text-sm text-gray-500">{t.created_at}</td>
                      <td className="p-4 space-x-3">
                        <a
                          href={`/admin/tournaments/${t.id}/edit`}
                          className="text-blue-600 underline hover:text-blue-800 text-sm"
                        >
                          Edit
                        </a>
                        <a
                          href={`/admin/tournaments/${t.id}/balance`}
                          className="text-emerald-700 underline hover:text-emerald-900 text-sm"
                        >
                          Balance
                        </a>
                        <a
                          href={`/admin/tournaments/${t.id}/bracket`}
                          className="text-violet-700 underline hover:text-violet-900 text-sm"
                        >
                          Bracket
                        </a>
                        <a
                          href={`/admin/tournaments/${t.id}/league`}
                          className="text-emerald-700 underline hover:text-emerald-900 text-sm"
                        >
                          League
                        </a>
                        <a
                          href={`/admin/tournaments/${t.id}/vct`}
                          className="text-orange-700 underline hover:text-orange-900 text-sm"
                        >
                          VCT
                        </a>
                        <a
                          href={`/tournaments/${t.id}`}
                          className="text-indigo-600 underline hover:text-indigo-800 text-sm"
                        >
                          View
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </div>
      </main>
    </ProtectedRoute>
  )
}