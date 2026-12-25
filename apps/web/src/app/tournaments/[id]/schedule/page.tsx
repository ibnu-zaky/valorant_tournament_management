'use client'

import { useEffect, useState } from 'react'
import { api, Match, Tournament } from '../../../../lib/api'

function getBracketLabel(match: Match, format?: Tournament['format']) {
  const vetoLog = match.veto_log
  if (vetoLog && typeof vetoLog === 'object' && !Array.isArray(vetoLog) && 'bracket' in vetoLog) {
    const bracket = vetoLog.bracket
    if (typeof bracket === 'string') return bracket
  }
  return format === 'LEAGUE' ? 'LEAGUE' : 'UPPER'
}

export default function TournamentSchedulePage({ params }: { params: { id: string } }) {
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [matches, setMatches] = useState<Match[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const response = await api.bracket.get(params.id)
        setTournament(response.data.tournament)
        setMatches(response.data.matches)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Jadwal turnamen gagal dimuat')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [params.id])

  const sections = matches.reduce<Record<string, Match[]>>((groups, match) => {
    const bracket = getBracketLabel(match, tournament?.format)
    const title = bracket === 'GRAND_FINAL'
      ? 'Grand final'
      : bracket === 'LOWER'
        ? `Lower bracket · ronde ${match.round_number}`
        : bracket === 'LEAGUE'
          ? `Ronde ${match.round_number}`
          : `Upper bracket · ronde ${match.round_number}`
    groups[title] ??= []
    groups[title].push(match)
    return groups
  }, {})

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <a href={`/tournaments/${params.id}`} className="text-sm text-blue-600 hover:underline">
          ← Kembali ke turnamen
        </a>
        <header>
          <p className="text-sm font-medium text-blue-700">Jadwal dan hasil</p>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">
            {tournament?.title ?? 'Turnamen'}
          </h1>
        </header>

        {loading && <p className="text-sm text-gray-500" role="status">Memuat jadwal…</p>}
        {error && <p className="rounded-md bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</p>}
        {!loading && !error && matches.length === 0 && (
          <div className="rounded-lg border bg-white p-6 text-sm text-gray-600">
            Jadwal belum tersedia untuk turnamen ini.
          </div>
        )}

        {!loading && !error && Object.entries(sections).map(([title, sectionMatches]) => (
          <section key={title} className="space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {sectionMatches.map((match) => (
                <article key={match.id} className="rounded-lg border bg-white p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-gray-500">Match {match.match_order}</span>
                    <span className="rounded-full bg-gray-100 px-2 py-1 text-xs text-gray-700">
                      {match.status === 'COMPLETED' ? 'Selesai' : match.status === 'LIVE' ? 'Live' : match.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                    <span className={match.winner_id === match.team_a_id ? 'font-semibold text-gray-900' : 'text-gray-700'}>
                      {match.team_a?.name ?? 'Menunggu tim'}
                    </span>
                    <span className="font-mono text-right text-gray-900">{match.team_a_score ?? '—'}</span>
                    <span className={match.winner_id === match.team_b_id ? 'font-semibold text-gray-900' : 'text-gray-700'}>
                      {match.team_b?.name ?? (match.status === 'COMPLETED' ? 'Bye' : 'Menunggu tim')}
                    </span>
                    <span className="font-mono text-right text-gray-900">{match.team_b_score ?? '—'}</span>
                  </div>
                  {match.map_results && match.map_results.length > 0 && (
                    <ul className="mt-3 space-y-1 border-t pt-3 text-xs text-gray-500">
                      {match.map_results.map((map) => (
                        <li key={map.id} className="flex justify-between gap-3">
                          <span>{map.map_name}</span>
                          <span className="font-mono">{map.team_a_score}–{map.team_b_score}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}
