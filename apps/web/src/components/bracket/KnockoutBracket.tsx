'use client'

import { useMemo, useState } from 'react'
import { Match, Tournament } from '../../lib/api'
import { MatchCard } from './MatchCard'

export function KnockoutBracket({
  tournament,
  matches,
  onScoreSubmit,
}: {
  tournament: Tournament
  matches: Match[]
  onScoreSubmit: (matchId: string, scores: { team_a_score: number; team_b_score: number }) => void
}) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [showScoreModal, setShowScoreModal] = useState(false)
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null)
  const [scoreTeamA, setScoreTeamA] = useState(0)
  const [scoreTeamB, setScoreTeamB] = useState(0)

  const upper = matches.filter((m) => (m.veto_log as any)?.bracket !== 'LOWER' && (m.veto_log as any)?.bracket !== 'GRAND_FINAL')
  const lower = matches.filter((m) => (m.veto_log as any)?.bracket === 'LOWER')
  const grand = matches.filter((m) => (m.veto_log as any)?.bracket === 'GRAND_FINAL')
  const useUpper = upper.length > 0 ? upper : matches

  const maxRound = useUpper.length > 0 ? Math.max(...useUpper.map((m) => m.round_number)) : 1
  const rounds = Array.from({ length: maxRound }, (_, i) => i + 1)
  const byRound = useMemo(() => {
    const m = new Map<number, Match[]>()
    for (const r of rounds) {
      m.set(
        r,
        useUpper.filter((x) => x.round_number === r).sort((a, b) => a.match_order - b.match_order),
      )
    }
    return m
  }, [useUpper, rounds])

  const lowerMax = lower.length > 0 ? Math.max(...lower.map((m) => m.round_number)) : 0
  const lowerRounds = Array.from({ length: lowerMax }, (_, i) => i + 1)
  const lowerByRound = useMemo(() => {
    const m = new Map<number, Match[]>()
    for (const r of lowerRounds) {
      m.set(r, lower.filter((x) => x.round_number === r).sort((a, b) => a.match_order - b.match_order))
    }
    return m
  }, [lower, lowerRounds])

  const handleScoreSubmit = () => {
    const match = matches.find((m) => m.id === editingMatchId)
    if (!match) return
    onScoreSubmit(match.id, { team_a_score: scoreTeamA, team_b_score: scoreTeamB })
    setShowScoreModal(false)
    setEditingMatchId(null)
    setScoreTeamA(0)
    setScoreTeamB(0)
  }

  const colW = 260
  const cardH = 96
  const gapY = 24

  const renderGrid = (title: string, _list: Match[], rs: number[], by: Map<number, Match[]>) => {
    const maxR = rs.length
    const base = (by.get(rs[0] ?? 1) || []).length || 1
    const w = maxR * colW
    const h = Math.max(1, base) * (cardH + gapY)
    const p = (round: number, matchOrder: number) => {
      const count = (by.get(round) || []).length || 1
      const span = h / count
      const minR = rs.length ? Math.min(...rs) : 1
      return { x: (round - minR) * colW + 16, y: (matchOrder - 1) * span + (span - cardH) / 2 }
    }
    return (
      <div className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">{title}</h2>
        <div className="overflow-x-auto rounded-lg border bg-white p-4">
          <div className="relative" style={{ width: w, height: h, minHeight: cardH + 24 }}>
            <svg className="absolute inset-0 pointer-events-none" width={w} height={h} aria-hidden="true">
              {rs.flatMap((r) => {
                if (r >= Math.max(...rs)) return []
                const current = by.get(r) || []
                return current.map((match) => {
                  const from = p(r, match.match_order)
                  const targetOrder = Math.ceil(match.match_order / 2)
                  const to = p(r + 1, targetOrder)
                  const x1 = from.x + 224
                  const y1 = from.y + cardH / 2
                  const x2 = to.x
                  const y2 = to.y + cardH / 2
                  const mid = (x1 + x2) / 2
                  return <path key={`${match.id}-line`} d={`M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`} fill="none" stroke="#cbd5e1" strokeWidth="2" />
                })
              })}
            </svg>
            {rs.map((round) => {
              const items = by.get(round) || []
              return (
                <div key={round}>
                  <div className="absolute text-xs font-semibold uppercase tracking-wide text-gray-500" style={{ left: (round - (rs.length ? Math.min(...rs) : 1)) * colW + 16, top: -4 }}>
                    Round {round}
                  </div>
                  {items.map((match) => {
                    const pp = p(round, match.match_order)
                    return (
                      <div key={match.id} className={`absolute rounded-md ${hovered === match.id ? 'ring-2 ring-blue-200' : ''}`} style={{ left: pp.x, top: pp.y }}
                        onMouseEnter={() => setHovered(match.id)} onMouseLeave={() => setHovered(null)}>
                        <MatchCard match={match} selected={hovered === match.id} onClick={(m) => {
                          if (m.status === 'COMPLETED') return
                          setEditingMatchId(m.id); setScoreTeamA(m.team_a_score ?? 0); setScoreTeamB(m.team_b_score ?? 0); setShowScoreModal(true)
                        }} />
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {renderGrid(lower.length > 0 ? 'Upper Bracket' : 'Bracket', useUpper, rounds, byRound)}
      {lower.length > 0 && renderGrid('Lower Bracket', lower, lowerRounds, lowerByRound)}
      {grand.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">Grand Final</h2>
          <div className="flex flex-wrap gap-4">
            {grand.sort((a,b)=>a.round_number-b.round_number || a.match_order-b.match_order).map((match) => (
              <MatchCard key={match.id} match={match} selected={hovered === match.id} onClick={(m) => {
                if (m.status === 'COMPLETED') return
                setEditingMatchId(m.id); setScoreTeamA(m.team_a_score ?? 0); setScoreTeamB(m.team_b_score ?? 0); setShowScoreModal(true)
              }} />
            ))}
          </div>
        </div>
      )}

      {showScoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <h2 className="mb-4 text-xl font-bold text-gray-900">Enter Score</h2>
            <p className="mb-4 text-sm text-gray-500">
              {tournament.title} · Match {matches.find((m) => m.id === editingMatchId)?.match_order ?? '-'}
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Team A Score</label>
                <input
                  type="number"
                  value={scoreTeamA}
                  onChange={(e) => setScoreTeamA(Number(e.target.value) || 0)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  min={0}
                  max={99}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Team B Score</label>
                <input
                  type="number"
                  value={scoreTeamB}
                  onChange={(e) => setScoreTeamB(Number(e.target.value) || 0)}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
                  min={0}
                  max={99}
                />
              </div>
            </div>
            <div className="flex gap-3 pt-6">
              <button
                type="button"
                onClick={() => setShowScoreModal(false)}
                className="flex-1 rounded-md bg-gray-200 px-4 py-2 text-sm hover:bg-gray-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleScoreSubmit}
                className="flex-1 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
