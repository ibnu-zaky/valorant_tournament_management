import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { MatchStatus } from '@prisma/client'
import { PUBLIC_USER_SELECT } from '../../lib/user'
import { advanceWinner } from '../bracket/bracket.service'

const STATUS_ORDER: Record<MatchStatus, number> = {
  SCHEDULED: 0,
  VETO: 1,
  LIVE: 2,
  COMPLETED: 3,
}

export interface MatchDetail {
  id: string
  tournament_id: string
  round_number: number
  match_order: number
  team_a_id: string | null
  team_b_id: string | null
  team_a_score: number | null
  team_b_score: number | null
  winner_id: string | null
  selected_maps: any
  veto_log: any
  best_of: number
  status: MatchStatus
  created_at: Date
  updated_at: Date
}

export async function getMatch(id: string): Promise<MatchDetail | null> {
  return prisma.matches.findUnique({
    where: { id },
    include: {
      team_a: { include: { members: { include: { user: { select: PUBLIC_USER_SELECT } } } } },
      team_b: { include: { members: { include: { user: { select: PUBLIC_USER_SELECT } } } } },
      map_results: { orderBy: { created_at: 'asc' } },
    },
  })
}

export async function listMatches(tournamentId: string) {
  return prisma.matches.findMany({
    where: { tournament_id: tournamentId },
    orderBy: [{ round_number: 'asc' }, { match_order: 'asc' }],
    include: {
      team_a: true,
      team_b: true,
      winner: true,
    },
  })
}

export interface ScoreEntry {
  team_a_score: number
  team_b_score: number
}

export async function updateMatchScore(matchId: string, body: ScoreEntry) {
  const match = await prisma.matches.findUnique({ where: { id: matchId } })
  if (!match) {
    throw new HttpError(404, 'Match not found')
  }
  if (match.status !== MatchStatus.LIVE) {
    throw new HttpError(400, 'Match must be LIVE before recording a result')
  }
  if (!match.team_a_id || !match.team_b_id) {
    throw new HttpError(400, 'Match teams not set')
  }

  const a = body.team_a_score
  const b = body.team_b_score
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b) {
    throw new HttpError(400, 'Invalid scores')
  }
  if (a > 13 || b > 13) {
    throw new HttpError(400, 'Invalid scores')
  }
  if (match.best_of > 1) {
    const win = Math.ceil(match.best_of / 2)
    if (a > win || b > win || (a !== win && b !== win)) {
      throw new HttpError(400, 'Invalid scores')
    }
  }

  const winner_id = a > b ? match.team_a_id : match.team_b_id

  const result = await prisma.matches.update({
    where: { id: matchId },
    data: {
      team_a_score: a,
      team_b_score: b,
      winner_id,
      status: MatchStatus.COMPLETED,
    },
  })
  await advanceWinner({ ...match, winner_id })
  return result
}

export async function updateMatchStatus(
  matchId: string,
  status: MatchStatus
) {
  const match = await prisma.matches.findUnique({ where: { id: matchId } })
  if (!match) {
    throw new HttpError(404, 'Match not found')
  }
  const from = match.status
  const fromOrder = STATUS_ORDER[from]
  const toOrder = STATUS_ORDER[status]
  if (fromOrder === undefined || toOrder === undefined) {
    throw new HttpError(400, `Invalid match status: ${status}`)
  }
  if (from === MatchStatus.COMPLETED) {
    throw new HttpError(400, 'Cannot change status of COMPLETED match')
  }
  if (status === MatchStatus.COMPLETED && !hasValidResult(match)) {
    throw new HttpError(400, 'Cannot complete match without a result')
  }
  if (toOrder !== fromOrder + 1) {
    throw new HttpError(400, `Invalid status transition: ${from} → ${status}`)
  }
  return prisma.matches.update({
    where: { id: matchId },
    data: { status },
  })
}

function hasValidResult(match: {
  team_a_id: string | null
  team_b_id: string | null
  team_a_score: number | null
  team_b_score: number | null
  winner_id: string | null
  best_of: number
}) {
  const { team_a_id, team_b_id, team_a_score, team_b_score, winner_id, best_of } = match
  if (
    !team_a_id ||
    !team_b_id ||
    team_a_score === null ||
    team_b_score === null ||
    winner_id === null ||
    !Number.isInteger(team_a_score) ||
    !Number.isInteger(team_b_score) ||
    team_a_score < 0 ||
    team_b_score < 0 ||
    team_a_score > 13 ||
    team_b_score > 13 ||
    team_a_score === team_b_score
  ) {
    return false
  }

  if (best_of > 1) {
    const seriesWins = Math.ceil(best_of / 2)
    if (
      team_a_score > seriesWins ||
      team_b_score > seriesWins ||
      (team_a_score !== seriesWins && team_b_score !== seriesWins)
    ) {
      return false
    }
  }

  return winner_id === (team_a_score > team_b_score ? team_a_id : team_b_id)
}

export async function createMatch(tournamentId: string, roundNumber: number, matchOrder: number, teamAId: string | null, teamBId: string | null) {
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
      selected_maps: [],
      veto_log: [],
      best_of: 1,
      status: MatchStatus.SCHEDULED,
    },
  })
}