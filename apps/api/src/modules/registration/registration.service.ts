import { partyRegisterSchema } from './dto/party-register.dto'
import { soloRegisterSchema } from './dto/solo-register.dto'
import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { CurrentRank, Role } from '@prisma/client'

async function ensureUserExists(riotId: string) {
  const user = await prisma.users.findUnique({ where: { riot_id: riotId } })
  if (!user) {
    throw new HttpError(400, `User not found: ${riotId}`)
  }
  return user
}

export async function registerParty(tournamentId: string, body: unknown, captainId: string) {
  const validated = partyRegisterSchema.parse(body)

  const tournament = await prisma.tournaments.findUnique({
    where: { id: tournamentId },
  })
  if (!tournament) {
    throw new HttpError(404, 'Tournament not found')
  }
  if (tournament.status !== 'OPEN') {
    throw new HttpError(400, 'Tournament is not open for registration')
  }
  if (tournament.registration_mode === 'SOLO_DUO_BALANCED') {
    throw new HttpError(400, 'Party registration not allowed for solo/duo balanced mode')
  }

  const captain = await ensureUserExists(validated.captain_id)
  if (captain.id !== captainId) {
    throw new HttpError(403, 'Captain ID does not match authenticated user')
  }

  const allRiotIds = [...validated.member_riot_ids, ...validated.sub_riot_ids]
  const uniqueRiotIds = new Set(allRiotIds)
  if (uniqueRiotIds.size !== allRiotIds.length) {
    throw new HttpError(400, 'Duplicate Riot IDs in registration')
  }

  await Promise.all(allRiotIds.map(ensureUserExists))

  const team = await prisma.teams.create({
    data: {
      tournament_id: tournamentId,
      name: `${captain.username}\u2019s Team`,
      captain_id: captainId,
      avg_rank_weight: 0,
      group_name: null,
    },
  })

  await Promise.all([
    ...validated.member_riot_ids.map((rid) =>
      prisma.users.findUnique({ where: { riot_id: rid } }).then((u) =>
        prisma.team_members.create({
          data: {
            team_id: team.id,
            user_id: u!.id,
            is_substitute: false,
          },
        })
      )
    ),
    ...validated.sub_riot_ids.map((rid) =>
      prisma.users.findUnique({ where: { riot_id: rid } }).then((u) =>
        prisma.team_members.create({
          data: {
            team_id: team.id,
            user_id: u!.id,
            is_substitute: true,
          },
        })
      )
    ),
  ])

  return team
}

export async function registerSolo(tournamentId: string, body: unknown, userId: string) {
  const validated = soloRegisterSchema.parse(body)

  const tournament = await prisma.tournaments.findUnique({
    where: { id: tournamentId },
  })
  if (!tournament) {
    throw new HttpError(404, 'Tournament not found')
  }
  if (tournament.status !== 'OPEN') {
    throw new HttpError(400, 'Tournament is not open for registration')
  }
  if (!['SOLO_DUO_BALANCED', 'HYBRID'].includes(tournament.registration_mode)) {
    throw new HttpError(400, 'Solo registration not allowed for party-only mode')
  }

  await ensureUserExists(validated.riot_id)

  return {
    tournament_id: tournamentId,
    user_id: userId,
    duo_partner_riot_id: validated.duo_partner_riot_id ?? null,
  }
}

export async function getRegistrationStatus(tournamentId: string, userId: string) {
  const tournament = await prisma.tournaments.findUnique({
    where: { id: tournamentId },
  })
  if (!tournament) {
    throw new HttpError(404, 'Tournament not found')
  }

  const team = await prisma.teams.findFirst({
    where: { tournament_id: tournamentId, captain_id: userId },
  })
  if (team) {
    return { tournament_id: tournamentId, user_id: userId, is_captain: true, is_member: true, team_id: team.id }
  }

  const member = await prisma.team_members.findFirst({
    where: { user_id: userId, team: { tournament_id: tournamentId } },
  })
  if (member) {
    return { tournament_id: tournamentId, user_id: userId, is_captain: false, is_member: true, team_id: member.team_id }
  }

  return { tournament_id: tournamentId, user_id: userId, is_captain: false, is_member: false, team_id: null }
}