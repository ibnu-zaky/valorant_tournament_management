import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { MatchStatus, TournamentStatus } from '@prisma/client'

export async function getTournament(id: string) {
  const tournament = await prisma.tournaments.findUnique({
    where: { id },
    include: { teams: true, matches: true },
  })
  if (!tournament) throw new HttpError(404, 'Tournament not found')
  return tournament
}

export async function listMatches(tournamentId: string) {
  return prisma.matches.findMany({ where: { tournament_id: tournamentId } })
}

export async function createMatch(tournamentId: string, roundNumber: number, matchOrder: number, teamAId: string, teamBId: string) {
  return prisma.matches.create({
    data: {
      tournament_id: tournamentId,
      round_number: roundNumber,
      match_order: matchOrder,
      team_a_id: teamAId,
      team_b_id: teamBId,
      team_a_score: null,
      team_b_score: null,
      winner_id: null,
      status: MatchStatus.SCHEDULED,
    },
  })
}

export function advanceMatch(matchId: string) {
  return prisma.matches.update({ where: { id: matchId }, data: { status: MatchStatus.COMPLETED } })
}

function isPowerOf2(x: number) {
  return x > 0 && (x & (x - 1)) === 0
}

type Team = { id: string; name: string; avg_rank_weight: number }

function seedOrder(size: number): number[] {
  if (size === 1) return [1]
  const prev = seedOrder(size / 2)
  const out: number[] = []
  for (const p of prev) {
    out.push(p)
    out.push(size + 1 - p)
  }
  return out
}

export async function generateBracket(tournamentId: string, userId: string) {
  const tournament = await prisma.tournaments.findUnique({
    where: { id: tournamentId },
    include: { teams: true },
  })
  if (!tournament) throw new HttpError(404, 'Tournament not found')
  if (tournament.status !== TournamentStatus.OPEN) throw new HttpError(400, 'Tournament is not open')
  if (tournament.format !== 'KNOCKOUT_SINGLE' && tournament.format !== 'KNOCKOUT_DOUBLE') {
    throw new HttpError(400, 'Tournament is not a knockout format')
  }
  const teams = (tournament.teams as Team[]).sort((a, b) => b.avg_rank_weight - a.avg_rank_weight)
  const n = teams.length
  if (n < 2) throw new HttpError(400, 'Need at least 2 teams')

  const size = 2 ** Math.ceil(Math.log2(n))
  const rounds = Math.log2(size)
  const byes = size - n
  const slots: (Team | null)[] = new Array(size).fill(null)
  if (byes === 0) {
    const order = seedOrder(size)
    for (let i = 0; i < n; i++) slots[order[i] - 1] = teams[i]
  } else {
    const pairs = size / 2
    const byePairs: number[] = []
    let lo = 0, hi = pairs - 1
    while (byePairs.length < byes && lo <= hi) {
      byePairs.push(lo++)
      if (byePairs.length < byes) byePairs.push(hi--)
    }
    const byeSet = new Set(byePairs)
    let seedIdx = 0
    let teamIdx = byes
    for (let p = 0; p < pairs; p++) {
      if (byeSet.has(p)) {
        slots[p * 2] = teams[seedIdx++]
      } else {
        slots[p * 2] = teams[teamIdx++]
        slots[p * 2 + 1] = teams[teamIdx++]
      }
    }
  }

  const created: { id: string; round_number: number; match_order: number; bracket: string; is_bye: boolean; winner_id: string | null; team_a_id: string | null; team_b_id: string | null }[] = []

  // round 1
  for (let i = 0; i < size / 2; i++) {
    const a = slots[i * 2]
    const b = slots[i * 2 + 1]
    const isBye = !(a && b)
    const winner = isBye ? (a?.id ?? b?.id ?? null) : null
    const match = await prisma.matches.create({
      data: {
        tournament_id: tournamentId,
        round_number: 1,
        match_order: i + 1,
        team_a_id: a?.id ?? null,
        team_b_id: b?.id ?? null,
        team_a_score: null,
        team_b_score: null,
        winner_id: winner,
        status: isBye ? MatchStatus.COMPLETED : MatchStatus.SCHEDULED,
        veto_log: { bracket: 'UPPER' } as any,
      },
    })
    created.push({ ...match, bracket: 'UPPER', is_bye: isBye, winner_id: winner, team_a_id: a?.id ?? null, team_b_id: b?.id ?? null })
  }

  // later rounds
  let matchesInRound = size / 4
  for (let r = 2; r <= rounds; r++) {
    for (let m = 1; m <= matchesInRound; m++) {
      const match = await prisma.matches.create({
        data: {
          tournament_id: tournamentId,
          round_number: r,
          match_order: m,
          team_a_id: null,
          team_b_id: null,
          team_a_score: null,
          team_b_score: null,
          winner_id: null,
          status: MatchStatus.SCHEDULED,
          veto_log: { bracket: 'UPPER' } as any,
        },
      })
      created.push({ ...match, bracket: 'UPPER', is_bye: false, winner_id: null, team_a_id: null, team_b_id: null })
    }
    matchesInRound = Math.floor(matchesInRound / 2)
  }

  // advance byes into round 2
  const r1 = created.filter(m => m.bracket === 'UPPER' && m.round_number === 1).sort((a,b)=>a.match_order-b.match_order)
  const r2 = created.filter(m => m.bracket === 'UPPER' && m.round_number === 2).sort((a,b)=>a.match_order-b.match_order)
  for (let i = 0; i < r1.length; i++) {
    const m = r1[i]
    if (!m.is_bye || !m.winner_id) continue
    const target = r2[Math.floor(i / 2)]
    if (!target) continue
    const field = i % 2 === 0 ? 'team_a_id' : 'team_b_id'
    if (!target[field]) {
      await prisma.matches.update({ where: { id: target.id }, data: { [field]: m.winner_id } })
      ;(target as any)[field] = m.winner_id
    }
  }

  let total = created.length
  let lowerRounds = 0
  if (tournament.format === 'KNOCKOUT_DOUBLE') {
    // lower bracket: 2*(rounds-1) rounds
    lowerRounds = 2 * (rounds - 1)
    let lbCount = size / 4
    for (let r = 1; r <= lowerRounds; r++) {
      for (let m = 1; m <= lbCount; m++) {
        await prisma.matches.create({
          data: {
            tournament_id: tournamentId,
            round_number: r,
            match_order: m,
            team_a_id: null,
            team_b_id: null,
            team_a_score: null,
            team_b_score: null,
            winner_id: null,
            status: MatchStatus.SCHEDULED,
            veto_log: { bracket: 'LOWER' } as any,
          },
        })
        total++
      }
      if (r % 2 === 0) lbCount = Math.max(1, Math.floor(lbCount / 2))
    }
    // grand final + reset
    for (let i = 0; i < 2; i++) {
      await prisma.matches.create({
        data: {
          tournament_id: tournamentId,
          round_number: rounds + 1 + i,
          match_order: 1,
          team_a_id: null,
          team_b_id: null,
          team_a_score: null,
          team_b_score: null,
          winner_id: null,
          status: MatchStatus.SCHEDULED,
          veto_log: { bracket: 'GRAND_FINAL' } as any,
        },
      })
      total++
    }
  }

  await prisma.activity_log.create({
    data: {
      user_id: userId,
      action: 'GENERATE_BRACKET',
      entity_type: 'Tournament',
      entity_id: tournamentId,
      metadata_json: { format: tournament.format, teamCount: n, matchCount: total },
    },
  })

  const response: any = { matches: total, rounds }
  if (tournament.format === 'KNOCKOUT_DOUBLE') {
    response.upperRounds = rounds
    response.lowerRounds = lowerRounds
  }
  return response
}


export async function advanceWinner(match: { id: string; tournament_id: string; round_number: number; match_order: number; winner_id: string | null }) {
  if (!match.winner_id) return
  const nextRound = match.round_number + 1
  const targetOrder = Math.ceil(match.match_order / 2)
  const nextMatch = await prisma.matches.findFirst({
    where: {
      tournament_id: match.tournament_id,
      round_number: nextRound,
      match_order: targetOrder,
    },
  })
  if (!nextMatch) return
  const field = match.match_order % 2 === 1 ? 'team_a_id' : 'team_b_id'
  if ((nextMatch as any)[field]) return
  await prisma.matches.update({
    where: { id: nextMatch.id },
    data: { [field]: match.winner_id } as any,
  })
}

export async function getBracket(tournamentId: string) {
  const tournament = await prisma.tournaments.findUnique({ where: { id: tournamentId } })
  if (!tournament) throw new HttpError(404, 'Tournament not found')
  const matches = await prisma.matches.findMany({
    where: { tournament_id: tournamentId },
    orderBy: [{ round_number: 'asc' }, { match_order: 'asc' }],
    include: { team_a: true, team_b: true, winner: true },
  })
  return { tournament, matches }
}
