import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { TournamentStatus, MatchStatus, TournamentFormat } from '@prisma/client'

const STATUS_ORDER: Record<TournamentStatus, number> = {
  OPEN: 0,
  ONGOING: 1,
  COMPLETED: 2,
}

export async function getTournament(id: string) {
  const tournament = await prisma.tournaments.findUnique({
    where: { id },
    include: { teams: true, matches: true },
  })
  if (!tournament) {
    throw new HttpError(404, 'Tournament not found')
  }
  return tournament
}

export async function updateTournament(id: string, body: { title?: string; description?: string; format?: TournamentFormat; registration_mode?: 'PARTY_ONLY' | 'SOLO_DUO_BALANCED' | 'HYBRID'; status?: TournamentStatus; rules_json?: Record<string, any> }) {
  await getTournament(id)
  return prisma.tournaments.update({ where: { id }, data: body })
}

export async function updateTournamentStatus(id: string, newStatus: TournamentStatus, currentStatus?: TournamentStatus) {
  if (currentStatus) {
    if (STATUS_ORDER[currentStatus] >= STATUS_ORDER[newStatus]) {
      throw new HttpError(400, `Invalid status transition: ${currentStatus} → ${newStatus}`)
    }
  }
  return prisma.tournaments.update({ where: { id }, data: { status: newStatus } })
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