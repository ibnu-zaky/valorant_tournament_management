import { createTournamentSchema } from './dto/create-tournament.dto'
import { updateTournamentSchema } from './dto/update-tournament.dto'
import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { TournamentStatus } from '@prisma/client'

const STATUS_ORDER: Record<TournamentStatus, number> = {
  OPEN: 0,
  ONGOING: 1,
  COMPLETED: 2,
}

export async function createTournament(body: unknown) {
  const validated = createTournamentSchema.parse(body)
  return prisma.tournaments.create({
    data: {
      title: validated.title,
      description: validated.description,
      format: validated.format,
      registration_mode: validated.registration_mode,
      rules_json: validated.rules_json ?? {},
      status: 'OPEN',
    },
  })
}

export async function listTournaments(status?: string) {
  const where = status ? { status: status as TournamentStatus } : {}
  return prisma.tournaments.findMany({
    where,
    orderBy: { created_at: 'desc' },
  })
}

export async function getTournament(id: string) {
  const tournament = await prisma.tournaments.findUnique({
    where: { id },
    include: { teams: true },
  })
  if (!tournament) {
    throw new HttpError(404, 'Tournament not found')
  }
  return tournament
}

export async function updateTournament(id: string, body: unknown) {
  await getTournament(id)
  const validated = updateTournamentSchema.parse(body)
  return prisma.tournaments.update({
    where: { id },
    data: validated,
  })
}

export async function updateTournamentStatus(id: string, newStatus: TournamentStatus) {
  const tournament = await getTournament(id)
  const newOrder = STATUS_ORDER[newStatus]
  const currentOrder = STATUS_ORDER[tournament.status]
  if (newOrder === undefined || currentOrder === undefined) {
    throw new HttpError(400, `Invalid tournament status: ${newStatus}`)
  }
  if (newStatus === 'ONGOING') {
    const teamCount = await prisma.teams.count({ where: { tournament_id: id } })
    if (teamCount < 2) {
      throw new HttpError(400, 'Cannot start tournament with fewer than 2 teams')
    }
  }
  if (newStatus === 'COMPLETED') {
    const unfinishedMatches = await prisma.matches.count({
      where: { tournament_id: id, status: { not: 'COMPLETED' } },
    })
    if (unfinishedMatches > 0) {
      throw new HttpError(400, 'Cannot complete tournament with unfinished matches')
    }
  }
  if (newOrder !== currentOrder + 1) {
    throw new HttpError(
      400,
      `Invalid status transition: ${tournament.status} → ${newStatus}`,
    )
  }
  return prisma.tournaments.update({
    where: { id },
    data: { status: newStatus },
  })
}
