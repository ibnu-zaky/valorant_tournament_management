'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api, Tournament } from '../../lib/api'

const statusStyles: Record<Tournament['status'], string> = {
  OPEN: 'bg-green-100 text-green-800',
  ONGOING: 'bg-amber-100 text-amber-800',
  COMPLETED: 'bg-gray-100 text-gray-800',
}

export default function TournamentsPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        const res = await api.tournaments.list('OPEN')
        setTournaments(res.data ?? [])
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load tournaments')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [])

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="page-head">
          <div>
            <p className="home-eyebrow">Kompetisi komunitas</p>
            <h1>Daftar turnamen</h1>
            <p className="page-subtitle">Pilih format yang cocok, lalu ajak timmu.</p>
          </div>
        </header>

        {error && (
          <div className="rounded-md bg-red-50 p-4 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="empty-state-card" role="status">
            <span className="empty-state-spinner" aria-hidden="true" />
            <p>Memuat turnamen…</p>
          </div>
        ) : tournaments.length === 0 ? (
          <div className="empty-state-card">
            <span className="empty-state-icon" aria-hidden="true">◎</span>
            <h2>Belum ada turnamen terbuka</h2>
            <p>Turnamen yang menerima pendaftaran akan muncul di sini.</p>
            <Link className="app-button secondary" href="/dashboard">Kembali ke dashboard</Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {tournaments.map((tournament) => (
              <article key={tournament.id} className="rounded-lg border bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-semibold text-gray-900">{tournament.title}</h2>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusStyles[tournament.status]}`}
                  >
                    {tournament.status}
                  </span>
                </div>
                {tournament.description && (
                  <p className="mt-2 line-clamp-2 text-sm text-gray-600">{tournament.description}</p>
                )}
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-gray-500">Format</dt>
                    <dd className="font-medium text-gray-900">{tournament.format.replace(/_/g, ' ')}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">Registration</dt>
                    <dd className="font-medium text-gray-900">
                      {tournament.registration_mode.replace(/_/g, ' ')}
                    </dd>
                  </div>
                </dl>
                <a
                  href={`/tournaments/${tournament.id}`}
                  className="mt-4 inline-block text-sm font-medium text-blue-600 hover:underline"
                >
                  View tournament
                </a>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
