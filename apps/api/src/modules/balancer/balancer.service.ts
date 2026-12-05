import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'

export interface Registrant {
  userId: string
  riotId: string
  rankWeight: number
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

function snakeDraft(registrants: Registrant[], teamCount: number): Registrant[][] {
  if (teamCount <= 0 || registrants.length === 0) return []

  const sorted = [...registrants].sort((a, b) => b.rankWeight - a.rankWeight)
  const teams: Registrant[][] = Array(teamCount).fill([])
  const teamWeights = new Array(teamCount).fill(0)
  const teamSizes = new Array(teamCount).fill(0)

  for (const reg of sorted) {
    let bestIdx = 0
    let bestAvg = teamWeights[0] / Math.max(1, teamSizes[0])
    for (let t = 1; t < teamCount; t++) {
      const avg = teamWeights[t] / Math.max(1, teamSizes[t])
      if (avg < bestAvg) {
        bestAvg = avg
        bestIdx = t
      }
    }
    teams[bestIdx].push(reg)
    teamWeights[bestIdx] += reg.rankWeight
    teamSizes[bestIdx] += 1
  }

  return teams
}

export async function balanceTournament(
  tournamentId: string,
  registrants: Registrant[]
): Promise<BalanceResult> {
  if (registrants.length < 5) {
    throw new HttpError(400, 'Need at least 5 registrants')
  }
  if (registrants.length % 5 !== 0) {
    throw new HttpError(400, 'Registrant count must be multiple of 5')
  }

  const teamCount = registrants.length / 5
  const teams = snakeDraft(registrants, teamCount)

  const result: BalanceResult = { teams: [] }

  for (const team of teams) {
    const captain = await prisma.users.findUnique({ where: { id: team[0].userId } })
    const totalWeight = team.reduce((sum, r) => sum + r.rankWeight, 0)
    const avgRankWeight = totalWeight / team.length

    const newTeam = await prisma.teams.create({
      data: {
        tournament_id: tournamentId,
        name: `${captain?.username}\u2019s Team`,
        captain_id: team[0].userId,
        avg_rank_weight: avgRankWeight,
        group_name: null,
      },
    })

    await Promise.all(team.map((m, idx) =>
      prisma.team_members.create({
        data: {
          team_id: newTeam.id,
          user_id: m.userId,
          is_substitute: idx > 0,
        },
      })
    ))

    result.teams.push({
      id: newTeam.id,
      name: newTeam.name,
      captainId: newTeam.captain_id,
      members: team.map(m => ({ userId: m.userId, riotId: m.riotId })),
      avgRankWeight,
    })
  }

  return result
}