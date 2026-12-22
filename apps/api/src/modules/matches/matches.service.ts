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
  if (match.status === MatchStatus.COMPLETED) {
    throw new HttpError(400, 'Match already completed')
  }

  const scoresValid =
    body.team_a_score >= 0 && body.team_b_score >= 0 && body.team_a_score + body.team_b_score <= match.best_of * 2

  if (!scoresValid) {
    throw new HttpError(400, 'Invalid scores')
  }

  let winner_id: string | null = null
  if (body.team_a_score > body.team_b_score) winner_id = match.team_a_id
  else if (body.team_b_score > body.team_a_score) winner_id = match.team_b_id

  const result = await prisma.matches.update({
    where: { id: matchId },
    data: {
      team_a_score: body.team_a_score,
      team_b_score: body.team_b_score,
      winner_id,
      status: MatchStatus.COMPLETED,
    },
  })
  if (winner_id) {
    await advanceWinner({ ...match, winner_id })
  }
  return result
}

export async function updateMatchStatus(
  matchId: string,
  status: MatchStatus,
  currentStatus?: MatchStatus
) {
  if (currentStatus) {
    if (STATUS_ORDER[currentStatus] >= STATUS_ORDER[status]) {
      throw new HttpError(400, `Invalid status transition: ${currentStatus} → ${status}`)
    }
  }
  return prisma.matches.update({
    where: { id: matchId },
    data: { status },
  })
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