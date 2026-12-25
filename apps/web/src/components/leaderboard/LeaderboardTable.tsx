'use client'

import { useState } from 'react'
import { LeaderboardEntry } from '../../lib/api'

type Category = 'top_fraggers' | 'highest_kda' | 'most_first_bloods' | 'all'

const TABS: { key: Category; label: string }[] = [
  { key: 'top_fraggers', label: 'Top Fraggers' },
  { key: 'highest_kda', label: 'Highest KDA' },
  { key: 'most_first_bloods', label: 'Most First Bloods' },
  { key: 'all', label: 'All Players' },
]

type Props = {
  topFraggers: LeaderboardEntry[]
  highestKda: LeaderboardEntry[]
  mostFirstBloods: LeaderboardEntry[]
  all: LeaderboardEntry[]
}

export function LeaderboardTable({ topFraggers, highestKda, mostFirstBloods, all }: Props) {
  const [tab, setTab] = useState<Category>('top_fraggers')

  const rows: Record<Category, LeaderboardEntry[]> = {
    top_fraggers: topFraggers,
    highest_kda: highestKda,
    most_first_bloods: mostFirstBloods,
    all,
  }
  const current = rows[tab]

  return (
    <section className="rounded-lg border bg-white p-4">
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              tab === t.key ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'highest_kda' && (
        <p className="mb-3 text-xs text-gray-500">Minimum 3 maps played.</p>
      )}

      {current.length === 0 ? (
        <p className="text-sm text-gray-500">No stats yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">#</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Player</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Team</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Maps</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">K</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">D</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">A</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">KDA</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Avg ACS</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">FB</th>
                <th className="p-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">MVP</th>
              </tr>
            </thead>
            <tbody>
              {current.map((p, idx) => (
                <tr key={p.user_id} className="border-b border-gray-100">
                  <td className="p-3 text-gray-500">{idx + 1}</td>
                  <td className="p-3">
                    <div className="font-medium text-gray-900">{p.username}</div>
                    <div className="text-xs text-gray-500">{p.riot_id}</div>
                  </td>
                  <td className="p-3 text-gray-700">{p.team_name}</td>
                  <td className="p-3 text-gray-700">{p.maps_played}</td>
                  <td className="p-3 text-gray-700">{p.total_kills}</td>
                  <td className="p-3 text-gray-700">{p.total_deaths}</td>
                  <td className="p-3 text-gray-700">{p.total_assists}</td>
                  <td className="p-3 font-medium text-gray-900">{p.avg_kda.toFixed(2)}</td>
                  <td className="p-3 text-gray-700">{p.avg_acs.toFixed(1)}</td>
                  <td className="p-3 text-gray-700">{p.total_first_bloods}</td>
                  <td className="p-3 text-gray-700">{p.avg_mvp_score.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
