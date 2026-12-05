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
  if (STATUS_ORDER[newStatus] <= STATUS_ORDER[tournament.status]) {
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