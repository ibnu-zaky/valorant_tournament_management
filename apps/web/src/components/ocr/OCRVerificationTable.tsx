'use client'

import type { OcrPlayerStat } from '../../lib/api'

export type EditableOcrRow = {
  key: string
  user_id: string
  team_id: string
  ign: string
  agent_played: string
  acs: number
  kills: number
  deaths: number
  assists: number
  first_bloods: number
  confidence: number
  warnings: string[]
}

type PlayerOption = { user_id: string; ign: string; team_id: string; team_name: string }

type Props = {
  rows: EditableOcrRow[]
  playerOptions: PlayerOption[]
  onChange: (rows: EditableOcrRow[]) => void
}

function confClass(c: number): string {
  if (c < 0.7) return 'bg-red-50 text-red-700'
  if (c < 0.9) return 'bg-amber-50 text-amber-800'
  return 'text-gray-700'
}

function cellClass(conf: number): string {
  return conf < 0.7 ? 'bg-red-50 border-red-300' : conf < 0.9 ? 'bg-amber-50 border-amber-300' : 'border-gray-300'
}

export function makeRow(stat: OcrPlayerStat, opts: PlayerOption[], idx: number): EditableOcrRow {
  const uid = String(stat.user_id ?? '')
  const opt = opts.find((o) => o.user_id === uid) || opts.find((o) => o.ign === stat.matched_ign)
  return {
    key: `${uid || 'row'}-${idx}`,
    user_id: opt?.user_id ?? uid,
    team_id: opt?.team_id ?? '',
    ign: opt?.ign ?? stat.matched_ign ?? stat.ign ?? '',
    agent_played: '',
    acs: Number(stat.acs ?? 0),
    kills: Number(stat.kills ?? 0),
    deaths: Number(stat.deaths ?? 0),
    assists: Number(stat.assists ?? 0),
    first_bloods: Number(stat.first_bloods ?? 0),
    confidence: Number(stat.overall_confidence ?? stat.confidence ?? 0),
    warnings: stat.warnings ?? [],
  }
}

export function OCRVerificationTable({ rows, playerOptions, onChange }: Props) {
  const update = (i: number, patch: Partial<EditableOcrRow>) => {
    const next = rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r))
    onChange(next)
  }

  const onPlayerSelect = (i: number, userId: string) => {
    const opt = playerOptions.find((p) => p.user_id === userId)
    update(i, { user_id: userId, team_id: opt?.team_id ?? '', ign: opt?.ign ?? '' })
  }

  return (
    <div className="overflow-auto rounded-lg border bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th className="px-3 py-2">Player (IGN)</th>
            <th className="px-3 py-2">Team</th>
            <th className="px-3 py-2">Agent</th>
            <th className="px-3 py-2">ACS</th>
            <th className="px-3 py-2">K</th>
            <th className="px-3 py-2">D</th>
            <th className="px-3 py-2">A</th>
            <th className="px-3 py-2">FB</th>
            <th className="px-3 py-2">Conf</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.length === 0 && (
            <tr><td colSpan={9} className="px-3 py-6 text-center text-gray-400">No parsed rows. Upload and parse a screenshot.</td></tr>
          )}
          {rows.map((r, i) => (
            <tr key={r.key} className={r.confidence < 0.7 ? 'bg-red-50/40' : ''}>
              <td className="px-3 py-2">
                <select
                  value={r.user_id}
                  onChange={(e) => onPlayerSelect(i, e.target.value)}
                  className={`w-48 rounded border px-2 py-1 text-sm ${cellClass(r.confidence)}`}
                >
                  <option value="">-- select player --</option>
                  {playerOptions.map((p) => (
                    <option key={p.user_id} value={p.user_id}>{p.ign} ({p.team_name})</option>
                  ))}
                </select>
                {r.warnings.length > 0 && <div className="mt-1 text-[10px] text-red-600">{r.warnings.join('; ')}</div>}
              </td>
              <td className="px-3 py-2 text-xs text-gray-600">
                {playerOptions.find((p) => p.user_id === r.user_id)?.team_name || '-'}
              </td>
              <td className="px-3 py-2">
                <input
                  value={r.agent_played}
                  onChange={(e) => update(i, { agent_played: e.target.value })}
                  placeholder="e.g. Jett"
                  className="w-24 rounded border border-gray-300 px-2 py-1 text-sm"
                />
              </td>
              {(['acs', 'kills', 'deaths', 'assists', 'first_bloods'] as const).map((field) => (
                <td key={field} className="px-3 py-2">
                  <input
                    type="number"
                    min={0}
                    value={r[field]}
                    onChange={(e) => update(i, { [field]: Number(e.target.value) || 0 } as Partial<EditableOcrRow>)}
                    className={`w-16 rounded border px-2 py-1 text-sm ${cellClass(r.confidence)}`}
                  />
                </td>
              ))}
              <td className={`px-3 py-2 text-xs font-medium ${confClass(r.confidence)}`}>
                {(r.confidence * 100).toFixed(0)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
