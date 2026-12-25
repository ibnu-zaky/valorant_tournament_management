'use client'

import { useEffect, useState } from 'react'
import { api, Tournament } from '../../../lib/api'

const statusStyles: Record<Tournament['status'], string> = {
  OPEN: 'bg-green-100 text-green-800',
  ONGOING: 'bg-amber-100 text-amber-800',
  COMPLETED: 'bg-gray-100 text-gray-800',
}

export default function TournamentDetailPage({ params }: { params: { id: string } }) {
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        const res = await api.tournaments.get(params.id)
        setTournament(res.data)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load tournament')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [params.id])

  if (loading) {
    return <main className="min-h-screen p-8 text-sm text-gray-500">Loading tournament...</main>
  }

  if (error || !tournament) {
    return (
      <main className="min-h-screen p-8">
        <div className="mx-auto max-w-3xl space-y-4">
          <p className="text-sm text-red-600" role="alert">
            {error || 'Tournament not found'}
          </p>
          <a href="/tournaments" className="text-sm text-blue-600 hover:underline">
            ← Kembali ke daftar turnamen
          </a>
        </div>
      </main>
    )
  }

  const canRegister = tournament.status === 'OPEN'
  const allowsParty = tournament.registration_mode !== 'SOLO_DUO_BALANCED'
  const allowsSolo = tournament.registration_mode !== 'PARTY_ONLY'

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <a href="/tournaments" className="text-sm text-blue-600 hover:underline">
          ← Kembali ke daftar turnamen
        </a>

        <section className="rounded-xl border bg-white p-6">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-2xl font-bold text-gray-900">{tournament.title}</h1>
            <span
              className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusStyles[tournament.status]}`}
            >
              {tournament.status}
            </span>
          </div>

          {tournament.description && (
            <p className="mt-3 text-sm text-gray-700">{tournament.description}</p>
          )}

          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-gray-500">Format</dt>
              <dd className="font-medium text-gray-900">{tournament.format.replace(/_/g, ' ')}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Registration mode</dt>
              <dd className="font-medium text-gray-900">
                {tournament.registration_mode.replace(/_/g, ' ')}
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            {canRegister && allowsParty && (
              <a
                href={`/tournaments/${tournament.id}/register/party`}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Daftar sebagai tim
              </a>
            )}
            {canRegister && allowsSolo && (
              <a
                href={`/tournaments/${tournament.id}/register/solo`}
                className="rounded-md border border-blue-600 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50"
              >
                Daftar solo / duo
              </a>
            )}
            <a
              href={`/tournaments/${tournament.id}/leaderboard`}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Lihat klasemen
            </a>
            <a
              href={`/tournaments/${tournament.id}/schedule`}
              className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Jadwal dan hasil
            </a>
          </div>
          {!canRegister && (
            <p className="mt-3 text-sm text-gray-500">Pendaftaran turnamen ini sudah ditutup.</p>
          )}
        </section>
      </div>
    </main>
  )
}
