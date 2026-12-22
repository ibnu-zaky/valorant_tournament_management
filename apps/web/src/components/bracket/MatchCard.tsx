'use client'

import { Match, TeamSummary } from '../../lib/api'

type Props = {
  match: Match
  selected?: boolean
  onClick?: (match: Match) => void
}

function teamLabel(team: TeamSummary | null | undefined, fallback: string) {
  return team?.name ?? fallback
}

export function MatchCard({ match, selected, onClick }: Props) {
  const aWinner = match.winner_id && match.winner_id === match.team_a_id
  const bWinner = match.winner_id && match.winner_id === match.team_b_id
  const bye = !match.team_a_id || !match.team_b_id

  return (
    <button
      type="button"
      onClick={() => onClick?.(match)}
      className={`w-56 rounded-md border bg-white text-left shadow-sm transition ${
        selected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-400'
      }`}
    >
      <div className="flex items-center justify-between border-b px-3 py-1 text-[10px] uppercase tracking-wide text-gray-500">
        <span>R{match.round_number} · M{match.match_order}</span>
        <span className={match.status === 'COMPLETED' ? 'text-green-700' : 'text-amber-700'}>
          {bye && match.status === 'COMPLETED' ? 'BYE' : match.status}
        </span>
      </div>
      <div className={`flex items-center justify-between px-3 py-2 text-sm ${aWinner ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
        <span className="truncate pr-2">{teamLabel(match.team_a, 'TBD')}</span>
        <span className={`tabular-nums ${aWinner ? 'text-green-700' : 'text-gray-500'}`}>
          {match.team_a_score ?? '-'}
        </span>
      </div>
      <div className="border-t" />
      <div className={`flex items-center justify-between px-3 py-2 text-sm ${bWinner ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
        <span className="truncate pr-2">{teamLabel(match.team_b, 'TBD')}</span>
        <span className={`tabular-nums ${bWinner ? 'text-green-700' : 'text-gray-500'}`}>
          {match.team_b_score ?? '-'}
        </span>
      </div>
    </button>
  )
}
