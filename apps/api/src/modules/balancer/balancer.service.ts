import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'

export interface Registrant {
  userId: string
  riotId: string
}

export interface BalanceResult {
  teams: Array<{
    id: string
    name: string
    captainId: string
    members: Array<{ userId: string; riotId: string }>
    avgRankWeight: number
  }>
}

type RankedRegistrant = Registrant & { rankWeight: number; username: string }

function snakeDraft(registrants: RankedRegistrant[], teamCount: number): RankedRegistrant[][] {
  if (teamCount <= 0 || registrants.length === 0) return []

  const sorted = [...registrants].sort((a, b) => b.rankWeight - a.rankWeight)
  const teams: RankedRegistrant[][] = Array.from({ length: teamCount }, () => [])
  const teamWeights = new Array(teamCount).fill(0)
  const capacity = Math.ceil(sorted.length / teamCount)

  for (const reg of sorted) {
    let bestIdx = -1
    for (let t = 0; t < teamCount; t++) {
      if (teams[t].length >= capacity) continue
      if (bestIdx === -1 || teams[t].length < teams[bestIdx].length ||
        (teams[t].length === teams[bestIdx].length && teamWeights[t] < teamWeights[bestIdx])) {
        bestIdx = t
      }
    }
    if (bestIdx === -1) bestIdx = teamWeights.indexOf(Math.min(...teamWeights))
    teams[bestIdx].push(reg)
    teamWeights[bestIdx] += reg.rankWeight
  }

  return teams
}

export async function balanceTournament(
  tournamentId: string,
  registrants: Registrant[]
): Promise<BalanceResult> {
  const tournament = await prisma.tournaments.findUnique({ where: { id: tournamentId } })
  if (!tournament) {
    throw new HttpError(404, 'Tournament not found')
  }
  if (tournament.status !== 'OPEN') {
    throw new HttpError(400, 'Tournament is not open for balancing')
  }
  if (registrants.length < 5) {
    throw new HttpError(400, 'Need at least 5 registrants')
  }
  if (registrants.length % 5 !== 0) {
    throw new HttpError(400, 'Registrant count must be multiple of 5')
  }
  if (new Set(registrants.map(({ userId }) => userId)).size !== registrants.length) {
    throw new HttpError(400, 'Duplicate registrants are not allowed')
  }

  const teamCount = registrants.length / 5
  const rankedRegistrants = await Promise.all(registrants.map(async (registrant) => {
    const user = await prisma.users.findUnique({ where: { id: registrant.userId } })
    if (!user) {
      throw new HttpError(400, 'One or more registrants were not found')
    }
    if (user.riot_id !== registrant.riotId) {
      throw new HttpError(400, 'Registrant Riot ID does not match the account')
    }
    return { ...registrant, rankWeight: user.rank_weight, username: user.username }
  }))
  const teams = snakeDraft(rankedRegistrants, teamCount)

  return prisma.$transaction(async (tx) => {
    const result: BalanceResult = { teams: [] }

    for (const team of teams) {
      const captain = team[0]
      const totalWeight = team.reduce((sum, registrant) => sum + registrant.rankWeight, 0)
      const avgRankWeight = totalWeight / team.length
      const newTeam = await tx.teams.create({
        data: {
          tournament_id: tournamentId,
          name: `${captain.username}\u2019s Team`,
          captain_id: captain.userId,
          avg_rank_weight: avgRankWeight,
          group_name: null,
        },
      })

      await Promise.all(team.map((member) =>
        tx.team_members.create({
          data: {
            team_id: newTeam.id,
            user_id: member.userId,
            is_substitute: false,
          },
        })
      ))

      result.teams.push({
        id: newTeam.id,
        name: newTeam.name,
        captainId: newTeam.captain_id,
        members: team.map(({ userId, riotId }) => ({ userId, riotId })),
        avgRankWeight,
      })
    }

    return result
  })
}