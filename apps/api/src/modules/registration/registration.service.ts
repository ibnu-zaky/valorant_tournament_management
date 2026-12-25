import { partyRegisterSchema } from './dto/party-register.dto'
import { soloRegisterSchema } from './dto/solo-register.dto'
import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'

export interface Registrant {
  userId: string
  riotId: string
  rankWeight: number
  isSubstitute: boolean
}

export interface BalanceResult {
  teams: Array<{
    id: string
    name: string
    captainId: string
    members: Array<{ userId: string; riotId: string; isSubstitute: boolean }>
    avgRankWeight: number
  }>
}

export function rankWeightFor(rank: string): number {
  const weights: Record<string, number> = {
    IRON_1: 1, IRON_2: 2, IRON_3: 3, BRONZE_1: 4, BRONZE_2: 5, BRONZE_3: 6,
    SILVER_1: 7, SILVER_2: 8, SILVER_3: 9,
    GOLD_1: 10, GOLD_2: 11, GOLD_3: 12,
    PLATINUM_1: 13, PLATINUM_2: 14, PLATINUM_3: 15,
    DIAMOND_1: 16, DIAMOND_2: 17, DIAMOND_3: 18,
    ASCENDANT_1: 19, ASCENDANT_2: 20, ASCENDANT_3: 21,
    IMMORTAL_1: 22, IMMORTAL_2: 23, IMMORTAL_3: 24,
    RADIANT: 25,
  }
  return weights[rank] || 0
}

async function ensureUserExists(riotId: string) {
  const user = await prisma.users.findUnique({ where: { riot_id: riotId } })
  if (!user) {
    throw new HttpError(400, `User not found: ${riotId}`)
  }
  return user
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

  const user = await prisma.users.findUnique({ where: { id: userId } })
  if (!user || user.riot_id !== validated.riot_id) {
    throw new HttpError(400, 'Riot ID does not match the authenticated account')
  }

  const existing = await prisma.registrations.findFirst({
    where: { tournament_id: tournamentId, OR: [{ user_id: userId }, { duo_partner_id: userId }] },
  })
  const existingTeamMember = await prisma.team_members.findFirst({
    where: { user_id: userId, team: { tournament_id: tournamentId } },
  })
  if (existing || existingTeamMember) {
    throw new HttpError(400, 'User already registered for this tournament')
  }

  let duoPartnerId: string | null = null
  if (validated.duo_partner_riot_id) {
    const partner = await ensureUserExists(validated.duo_partner_riot_id)
    if (partner.id === userId) {
      throw new HttpError(400, 'Duo partner cannot be the authenticated account')
    }
    const partnerRegistration = await prisma.registrations.findFirst({
      where: { tournament_id: tournamentId, OR: [{ user_id: partner.id }, { duo_partner_id: partner.id }] },
    })
    const partnerTeamMember = await prisma.team_members.findFirst({
      where: { user_id: partner.id, team: { tournament_id: tournamentId } },
    })
    if (partnerRegistration || partnerTeamMember) {
      throw new HttpError(400, 'Duo partner already registered for this tournament')
    }
    duoPartnerId = partner.id
  }

  return prisma.registrations.create({
    data: {
      tournament_id: tournamentId,
      user_id: userId,
      type: duoPartnerId ? 'DUO' : 'SOLO',
      duo_partner_id: duoPartnerId,
      rank_weight: user.rank_weight,
    },
  })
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

  const captain = await prisma.users.findUnique({ where: { id: captainId } })
  if (!captain) {
    throw new HttpError(400, 'Captain not found')
  }

  const allRiotIds = [...validated.member_riot_ids, ...validated.sub_riot_ids]
  const uniqueRiotIds = new Set(allRiotIds)
  if (uniqueRiotIds.size !== allRiotIds.length) {
    throw new HttpError(400, 'Duplicate Riot IDs in registration')
  }

  const users = await Promise.all(allRiotIds.map((rid) => prisma.users.findUnique({ where: { riot_id: rid } })))
  if (users.some((u) => !u)) {
    throw new HttpError(400, 'One or more users not found')
  }

  const existingRegistration = await prisma.team_members.findFirst({
    where: {
      user_id: { in: users.map((u) => u!.id) },
      team: { tournament_id: tournamentId },
    },
  })
  if (existingRegistration) {
    throw new HttpError(400, 'One or more users already registered for this tournament')
  }

  return await prisma.$transaction(async (tx) => {
    const team = await tx.teams.create({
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
        tx.users.findUnique({ where: { riot_id: rid } }).then((u) =>
          tx.team_members.create({
            data: {
              team_id: team.id,
              user_id: u!.id,
              is_substitute: false,
            },
          })
        )
      ),
      ...validated.sub_riot_ids.map((rid) =>
        tx.users.findUnique({ where: { riot_id: rid } }).then((u) =>
          tx.team_members.create({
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
  })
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

  const registration = await prisma.registrations.findFirst({
    where: { tournament_id: tournamentId, OR: [{ user_id: userId }, { duo_partner_id: userId }] },
  })
  if (registration) {
    return {
      tournament_id: tournamentId,
      user_id: userId,
      is_captain: false,
      is_member: false,
      team_id: null,
      is_solo: registration.type === 'SOLO',
      registration_id: registration.id,
      rank_weight: registration.rank_weight,
    }
  }

  return { tournament_id: tournamentId, user_id: userId, is_captain: false, is_member: false, team_id: null }
}