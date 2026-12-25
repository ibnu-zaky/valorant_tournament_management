'use client'

import { AgentBreakdown } from '../../lib/api'

export function AgentPerformance({ agents }: { agents: AgentBreakdown[] }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Agent performance</h2>
      {agents.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No agent data yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wider text-slate-500">
                <th className="p-3">Agent</th>
                <th className="p-3">Maps</th>
                <th className="p-3">W-L</th>
                <th className="p-3">Win %</th>
                <th className="p-3">Avg ACS</th>
                <th className="p-3">KDA</th>
                <th className="p-3">K / D / A</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.agent} className="border-b border-slate-100 text-slate-700">
                  <td className="p-3 font-medium text-slate-900">{a.agent}</td>
                  <td className="p-3">{a.maps_played}</td>
                  <td className="p-3">{a.wins}-{a.losses}</td>
                  <td className="p-3">{(a.win_rate * 100).toFixed(0)}%</td>
                  <td className="p-3">{a.avg_acs.toFixed(1)}</td>
                  <td className="p-3">{a.avg_kda.toFixed(2)}</td>
                  <td className="p-3">{a.total_kills}/{a.total_deaths}/{a.total_assists}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
