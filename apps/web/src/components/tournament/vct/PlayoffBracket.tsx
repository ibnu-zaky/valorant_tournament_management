'use client'

import { useMemo } from 'react'
import { Match } from '../../../lib/api'
import { KnockoutBracket } from '../../bracket/KnockoutBracket'

export function PlayoffBracket({
  matches,
  onScoreSubmit,
}: {
  matches: Match[]
  onScoreSubmit: (matchId: string, scores: { team_a_score: number; team_b_score: number }) => void
}) {
  const playoff = useMemo(() => {
    const raw = matches.filter((m) => (m.veto_log as any)?.stage === 'PLAYOFF')
    // normalize round_number to 1..N per bracket so KnockoutBracket renders compactly
    const upper = raw.filter((m) => (m.veto_log as any)?.bracket === 'UPPER')
    const lower = raw.filter((m) => (m.veto_log as any)?.bracket === 'LOWER')
    const gf = raw.filter((m) => (m.veto_log as any)?.bracket === 'GRAND_FINAL')
    const remap = (arr: Match[]) => {
      const rounds = Array.from(new Set(arr.map((m) => m.round_number))).sort((a,b)=>a-b)
      const map = new Map(rounds.map((r,i)=>[r,i+1]))
      return arr.map((m) => ({ ...m, round_number: map.get(m.round_number) ?? m.round_number }))
    }
    return [...remap(upper), ...remap(lower), ...remap(gf)]
  }, [matches])

  if (playoff.length === 0) {
    return (
      <section className="rounded-lg border bg-white p-4">
        <h2 className="text-lg font-semibold text-gray-900 mb-2">Playoff</h2>
        <p className="text-sm text-gray-500">No playoff matches yet.</p>
      </section>
    )
  }

  const fakeTournament = { id: '', title: 'Playoff', description: null, format: 'VCT_HYBRID', registration_mode: 'HYBRID', rules_json: null, status: 'ONGOING', created_at: '', updated_at: '' } as any

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-gray-900">Playoff (Double Elimination)</h2>
      <KnockoutBracket tournament={fakeTournament} matches={playoff} onScoreSubmit={onScoreSubmit} />
    </section>
  )
}
