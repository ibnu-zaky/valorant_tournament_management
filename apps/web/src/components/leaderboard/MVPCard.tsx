'use client'

import { LeaderboardEntry } from '../../lib/api'

export function MVPCard({ mvp }: { mvp: LeaderboardEntry | null }) {
  if (!mvp) {
    return (
      <section className="rounded-lg border bg-white p-5">
        <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wider">Tournament MVP</h2>
        <p className="mt-3 text-sm text-gray-500">No stats yet.</p>
      </section>
    )
  }

  return (
    <section className="rounded-lg border border-amber-200 bg-amber-50 p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Tournament MVP</p>
      <div className="mt-3 flex items-start justify-between gap-4">
        <div>
          <p className="text-xl font-bold text-gray-900">{mvp.username}</p>
          <p className="text-sm text-gray-600">{mvp.riot_id}</p>
          <p className="mt-1 text-xs text-gray-500">{mvp.team_name}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-amber-700">{mvp.avg_mvp_score.toFixed(2)}</p>
          <p className="text-xs text-gray-500">avg MVP score</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-4 gap-3 text-sm">
        <div>
          <dt className="text-xs text-gray-500">Maps</dt>
          <dd className="font-medium text-gray-900">{mvp.maps_played}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">Avg ACS</dt>
          <dd className="font-medium text-gray-900">{mvp.avg_acs.toFixed(1)}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">K/D/A</dt>
          <dd className="font-medium text-gray-900">{mvp.total_kills}/{mvp.total_deaths}/{mvp.total_assists}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">KDA</dt>
          <dd className="font-medium text-gray-900">{mvp.avg_kda.toFixed(2)}</dd>
        </div>
      </dl>
    </section>
  )
}
