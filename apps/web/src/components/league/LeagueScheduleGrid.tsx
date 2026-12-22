'use client'

import { useMemo } from 'react'
import { Match } from '../../lib/api'

function teamName(m: Match, side: 'a' | 'b') {
  const t = side === 'a' ? m.team_a : m.team_b
  return t?.name || (side === 'a' ? m.team_a_id : m.team_b_id) || 'TBD'
}

function scoreLabel(m: Match) {
  if (m.status !== 'COMPLETED') return 'vs'
  const a = m.team_a_score ?? 0
  const b = m.team_b_score ?? 0
  return `${a} - ${b}`
}

export function LeagueScheduleGrid({ matches }: { matches: Match[] }) {
  const byRound = useMemo(() => {
    const map = new Map<number, Match[]>()
    for (const m of matches) {
      const arr = map.get(m.round_number) || []
      arr.push(m)
      map.set(m.round_number, arr)
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([round, list]) => ({
        round,
        list: [...list].sort((a, b) => a.match_order - b.match_order),
      }))
  }, [matches])

  return (
    <section className="rounded-lg border bg-white p-4">
      <h2 className="text-lg font-semibold text-gray-900 mb-3">Schedule</h2>
      {byRound.length === 0 ? (
        <p className="text-sm text-gray-500">No matches scheduled.</p>
      ) : (
        <div className="space-y-6">
          {byRound.map(({ round, list }) => (
            <div key={round}>
              <h3 className="text-sm font-medium text-gray-700 mb-2">Round {round}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((m) => (
                  <div key={m.id} className="rounded border border-gray-200 p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-gray-900">{teamName(m, 'a')}</span>
                      <span className="shrink-0 font-semibold text-gray-900">{scoreLabel(m)}</span>
                      <span className="truncate text-right text-gray-900">{teamName(m, 'b')}</span>
                    </div>
                    <div className="mt-2 text-xs text-gray-500">
                      {m.status === 'COMPLETED' ? 'Completed' : m.status}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}