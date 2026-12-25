'use client'

import { PlayerMatchHistoryItem } from '../../lib/api'

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function PlayerMatchHistory({ matches }: { matches: PlayerMatchHistoryItem[] }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Match history</h2>
      {matches.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No matches recorded yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wider text-slate-500">
                <th className="p-3">Date</th>
                <th className="p-3">Tournament</th>
                <th className="p-3">Team</th>
                <th className="p-3">Agent</th>
                <th className="p-3">ACS</th>
                <th className="p-3">K / D / A</th>
                <th className="p-3">Result</th>
              </tr>
            </thead>
            <tbody>
              {matches.map((m) => (
                <tr key={`${m.match_id}-${m.date}-${m.agent}`} className="border-b border-slate-100 text-slate-700">
                  <td className="p-3 whitespace-nowrap">{formatDate(m.date)}</td>
                  <td className="p-3">
                    <a href={`/tournaments/${m.tournament_id}`} className="text-blue-700 hover:underline">
                      {m.tournament_title}
                    </a>
                  </td>
                  <td className="p-3">{m.team_name}</td>
                  <td className="p-3">{m.agent}</td>
                  <td className="p-3">{m.acs}</td>
                  <td className="p-3">{m.kills}/{m.deaths}/{m.assists}</td>
                  <td className="p-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        m.result === 'WIN'
                          ? 'bg-emerald-100 text-emerald-800'
                          : m.result === 'LOSS'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {m.result}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
