'use client'

import { useMemo, useState } from 'react'
import { Match } from '../../../lib/api'

type GslMatch = Match & { veto_log?: { stage?: string; group?: string; label?: string } }

const labelText: Record<string, string> = {
  opening_1: 'Opening 1',
  opening_2: 'Opening 2',
  winners: 'Winners',
  losers: 'Losers',
  decider: 'Decider',
}

function name(team: Match['team_a']) {
  return team?.name || 'TBD'
}

function row(m: GslMatch) {
  const label = m.veto_log?.label ? (labelText[m.veto_log.label] || m.veto_log.label) : `Match ${m.match_order}`
  const score = m.status === 'COMPLETED' || m.team_a_score != null || m.team_b_score != null
    ? `${m.team_a_score ?? 0} - ${m.team_b_score ?? 0}`
    : 'vs'
  return { label, a: name(m.team_a), b: name(m.team_b), score, status: m.status }
}

export function GroupStage({ matches }: { matches: Match[] }) {
  const groups = useMemo(() => {
    const gsl = (matches as GslMatch[]).filter((m) => m.veto_log?.stage === 'GSL')
    const map = new Map<string, GslMatch[]>()
    for (const m of gsl) {
      const g = m.veto_log?.group || 'Group'
      if (!map.has(g)) map.set(g, [])
      map.get(g)!.push(m)
    }
    for (const [k, arr] of map) {
      arr.sort((a, b) => a.round_number - b.round_number || a.match_order - b.match_order)
      map.set(k, arr)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]))
  }, [matches])

  const [active, setActive] = useState(0)
  if (groups.length === 0) {
    return (
      <section className="rounded-lg border bg-white p-4">
        <h2 className="text-lg font-semibold text-gray-900 mb-2">Group Stage (GSL)</h2>
        <p className="text-sm text-gray-500">No group matches yet.</p>
      </section>
    )
  }

  const current = groups[Math.min(active, groups.length - 1)]

  return (
    <section className="rounded-lg border bg-white p-4">
      <h2 className="text-lg font-semibold text-gray-900 mb-3">Group Stage (GSL)</h2>
      <div className="flex gap-2 mb-4 flex-wrap">
        {groups.map(([name], i) => (
          <button
            key={name}
            type="button"
            onClick={() => setActive(i)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium border ${i === active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50">
              <th className="p-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Match</th>
              <th className="p-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Team A</th>
              <th className="p-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Score</th>
              <th className="p-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Team B</th>
              <th className="p-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
            </tr>
          </thead>
          <tbody>
            {current[1].map((m) => {
              const r = row(m)
              return (
                <tr key={m.id} className="border-b border-gray-100">
                  <td className="p-3 text-gray-700">{r.label}</td>
                  <td className="p-3 font-medium text-gray-900">{r.a}</td>
                  <td className="p-3 text-gray-700">{r.score}</td>
                  <td className="p-3 font-medium text-gray-900">{r.b}</td>
                  <td className="p-3 text-gray-500">{r.status}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
