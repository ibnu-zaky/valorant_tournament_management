'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { useAuth } from '../../../../../context/AuthContext'
import { RiotIdAutocomplete } from '../../../../../components/RiotIdAutocomplete'
import { api, BalanceResult, BalancedRegistrant, PublicUser, Tournament } from '../../../../../lib/api'

type RegistrantRow = BalancedRegistrant & { key: string }

export default function BalancePage({ params }: { params: { id: string } }) {
  const { user } = useAuth()
  const router = useRouter()
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [riotId, setRiotId] = useState('')
  const [registrants, setRegistrants] = useState<RegistrantRow[]>([])
  const [result, setResult] = useState<BalanceResult | null>(null)
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)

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
        setTournament(res.data)
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Failed to load tournament')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params.id])

  const addRegistrant = async () => {
    setRunError(null)
    const q = riotId.trim()
    if (!q) return
    try {
      const res = await api.users.search(q)
      const match: PublicUser | undefined =
        (res.data ?? []).find((u) => u.riot_id.toLowerCase() === q.toLowerCase()) ?? res.data?.[0]
      if (!match) {
        setRunError('Akun dengan Riot ID tersebut tidak ditemukan.')
        return
      }
      if (registrants.some((r) => r.userId === match.id)) {
        setRunError('Pemain sudah ditambahkan.')
        return
      }
      setRegistrants((prev) => [
        ...prev,
        {
          key: `${match.id}-${Date.now()}`,
          userId: match.id,
          riotId: match.riot_id,
        },
      ])
      setRiotId('')
    } catch (e: unknown) {
      setRunError(e instanceof Error ? e.message : 'Gagal mencari pemain.')
    }
  }

  const removeRegistrant = (key: string) => {
    setRegistrants((prev) => prev.filter((r) => r.key !== key))
  }

  const runBalancer = async () => {
    setRunError(null)
    setResult(null)
    if (registrants.length < 5) {
      setRunError('Tambahkan minimal 5 pemain.')
      return
    }
    if (registrants.length % 5 !== 0) {
      setRunError('Jumlah pemain harus kelipatan 5.')
      return
    }
    try {
      setRunning(true)
      const res = await api.tournaments.balance(
        params.id,
        registrants.map(({ userId, riotId }) => ({ userId, riotId })),
      )
      setResult(res.data)
    } catch (e: unknown) {
      setRunError(e instanceof Error ? e.message : 'Gagal menyusun tim.')
    } finally {
      setRunning(false)
    }
  }

  if (!user) return null

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <header className="space-y-1">
            <a href="/admin/tournaments" className="text-sm text-blue-600 hover:underline">
              ← Kembali ke turnamen
            </a>
            <h1 className="text-2xl font-bold text-gray-900">
              Susun tim{tournament ? `: ${tournament.title}` : ''}
            </h1>
            <p className="text-sm text-gray-600">
              Tambahkan pemain solo/duo, lalu jalankan penyusunan untuk melihat pratinjau tim.
            </p>
          </header>

          {error && <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {loading && <p className="text-sm text-gray-500">Memuat…</p>}

          {!loading && (
            <>
              <section className="space-y-4 rounded-lg border bg-white p-6">
                <h2 className="text-lg font-semibold text-gray-900">Pemain terdaftar</h2>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label htmlFor="riot-id" className="block text-sm font-medium text-gray-700">
                      Riot ID
                    </label>
                    <div className="mt-1">
                      <RiotIdAutocomplete
                        id="riot-id"
                        value={riotId}
                        onChange={setRiotId}
                        placeholder="Player#TAG"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addRegistrant}
                    className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Tambah pemain
                  </button>
                </div>

                {registrants.length === 0 ? (
                  <p className="text-sm text-gray-500">Belum ada pemain yang ditambahkan.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b bg-gray-50 text-left text-xs uppercase tracking-wider text-gray-500">
                          <th className="p-3">Riot ID</th>
                          <th className="p-3">User ID</th>
                          <th className="p-3">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {registrants.map((r) => (
                          <tr key={r.key} className="border-b">
                            <td className="p-3 font-medium text-gray-900">{r.riotId}</td>
                            <td className="p-3 font-mono text-xs text-gray-500">{r.userId}</td>
                            <td className="p-3">
                              <button
                                type="button"
                                onClick={() => removeRegistrant(r.key)}
                                className="text-red-600 hover:underline"
                              >
                                Hapus
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={runBalancer}
                    disabled={running}
                    className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {running ? 'Menyusun…' : 'Susun tim'}
                  </button>
                  <span className="text-sm text-gray-500">{registrants.length} pemain</span>
                </div>
                {runError && (
                  <p className="text-sm text-red-600" role="alert">
                    {runError}
                  </p>
                )}
              </section>

              {result && (
                <section className="space-y-4 rounded-lg border bg-white p-6">
                  <h2 className="text-lg font-semibold text-gray-900">Pratinjau tim</h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    {result.teams.map((team) => (
                      <div key={team.id} className="rounded-md border p-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-semibold text-gray-900">{team.name}</h3>
                          <span className="text-sm text-gray-600">
                            Rata-rata bobot peringkat:{' '}
                            <span className="font-medium text-gray-900">
                              {team.avgRankWeight.toFixed(2)}
                            </span>
                          </span>
                        </div>
                        <ul className="mt-3 space-y-1 text-sm text-gray-700">
                          {team.members.map((m) => (
                            <li key={m.userId} className="flex justify-between gap-2">
                              <span>{m.riotId}</span>
                              <span className="font-mono text-xs text-gray-400">{m.userId.slice(0, 8)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}
