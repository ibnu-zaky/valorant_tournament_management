import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { calcKda } from '../tournaments/leaderboard.service'

export type AgentBreakdown = {
  agent: string
  maps_played: number
  wins: number
  losses: number
  win_rate: number
  avg_acs: number
  avg_kda: number
  total_kills: number
  total_deaths: number
  total_assists: number
}

export type PlayerCareerStats = {
  player: {
    id: string
    username: string
    riot_id: string
    current_rank: string
    rank_weight: number
  }
  totals: {
    maps_played: number
    wins: number
    losses: number
    win_rate: number
    total_kills: number
    total_deaths: number
    total_assists: number
    total_first_bloods: number
    avg_acs: number
    avg_kda: number
    avg_mvp_score: number
  }
  per_agent: AgentBreakdown[]
}

export type PlayerMatchHistoryItem = {
  match_id: string
  date: string
  tournament_id: string
  tournament_title: string
  team_id: string
  team_name: string
  agent: string
  acs: number
  kills: number
  deaths: number
  assists: number
  result: 'WIN' | 'LOSS' | 'UNKNOWN'
}

function round4(n: number): number {
  return Number(n.toFixed(4))
}

export async function getPlayerStats(playerId: string): Promise<PlayerCareerStats> {
  const player = await prisma.users.findUnique({
    where: { id: playerId },
    select: { id: true, username: true, riot_id: true, current_rank: true, rank_weight: true },
  })
  if (!player) throw new HttpError(404, 'Player not found')

  const stats = await prisma.player_match_stats.findMany({
    where: { user_id: playerId },
    include: { match: { select: { winner_id: true } } },
  })

  const totals = {
    maps_played: 0,
    wins: 0,
    losses: 0,
    win_rate: 0,
    total_kills: 0,
    total_deaths: 0,
    total_assists: 0,
    total_first_bloods: 0,
    avg_acs: 0,
    avg_kda: 0,
    avg_mvp_score: 0,
  }

  const byAgent = new Map<string, {
    agent: string
    maps_played: number
    wins: number
    losses: number
    total_acs: number
    total_kills: number
    total_deaths: number
    total_assists: number
  }>()

  let totalAcs = 0
  let totalMvp = 0

  for (const s of stats) {
    totals.maps_played += 1
    totals.total_kills += s.kills
    totals.total_deaths += s.deaths
    totals.total_assists += s.assists
    totals.total_first_bloods += s.first_bloods
    totalAcs += s.acs
    totalMvp += s.mvp_score

    const isWin = s.match.winner_id != null && s.match.winner_id === s.team_id
    const isLoss = s.match.winner_id != null && s.match.winner_id !== s.team_id
    if (isWin) totals.wins += 1
    if (isLoss) totals.losses += 1

    const key = s.agent_played || 'Unknown'
    const prev = byAgent.get(key)
    if (!prev) {
      byAgent.set(key, {
        agent: key,
        maps_played: 1,
        wins: isWin ? 1 : 0,
        losses: isLoss ? 1 : 0,
        total_acs: s.acs,
        total_kills: s.kills,
        total_deaths: s.deaths,
        total_assists: s.assists,
      })
    } else {
      prev.maps_played += 1
      prev.wins += isWin ? 1 : 0
      prev.losses += isLoss ? 1 : 0
      prev.total_acs += s.acs
      prev.total_kills += s.kills
      prev.total_deaths += s.deaths
      prev.total_assists += s.assists
    }
  }

  const denom = Math.max(1, totals.maps_played)
  totals.avg_acs = round4(totalAcs / denom)
  totals.avg_kda = calcKda(totals.total_kills, totals.total_deaths, totals.total_assists)
  totals.avg_mvp_score = round4(totalMvp / denom)
  const decided = totals.wins + totals.losses
  totals.win_rate = round4(decided > 0 ? totals.wins / decided : 0)

  const per_agent: AgentBreakdown[] = Array.from(byAgent.values())
    .map((a) => {
      const decidedA = a.wins + a.losses
      return {
        agent: a.agent,
        maps_played: a.maps_played,
        wins: a.wins,
        losses: a.losses,
        win_rate: round4(decidedA > 0 ? a.wins / decidedA : 0),
        avg_acs: round4(a.total_acs / Math.max(1, a.maps_played)),
        avg_kda: calcKda(a.total_kills, a.total_deaths, a.total_assists),
        total_kills: a.total_kills,
        total_deaths: a.total_deaths,
        total_assists: a.total_assists,
      }
    })
    .sort((a, b) => b.maps_played - a.maps_played || b.avg_acs - a.avg_acs)

  return {
    player: {
      id: player.id,
      username: player.username,
      riot_id: player.riot_id,
      current_rank: String(player.current_rank),
      rank_weight: player.rank_weight,
    },
    totals,
    per_agent,
  }
}

export async function getPlayerMatches(playerId: string): Promise<PlayerMatchHistoryItem[]> {
  const player = await prisma.users.findUnique({ where: { id: playerId }, select: { id: true } })
  if (!player) throw new HttpError(404, 'Player not found')

  const stats = await prisma.player_match_stats.findMany({
    where: { user_id: playerId },
    include: {
      match: {
        select: {
          id: true,
          created_at: true,
          winner_id: true,
          tournament: { select: { id: true, title: true } },
        },
      },
      team: { select: { id: true, name: true } },
    },
    orderBy: { created_at: 'desc' },
  })

  return stats.map((s) => {
    let result: 'WIN' | 'LOSS' | 'UNKNOWN' = 'UNKNOWN'
    if (s.match.winner_id != null) {
      result = s.match.winner_id === s.team_id ? 'WIN' : 'LOSS'
    }
    return {
      match_id: s.match_id,
      date: s.created_at.toISOString(),
      tournament_id: s.match.tournament.id,
      tournament_title: s.match.tournament.title,
      team_id: s.team_id,
      team_name: s.team.name,
      agent: s.agent_played,
      acs: s.acs,
      kills: s.kills,
      deaths: s.deaths,
      assists: s.assists,
      result,
    }
  })
}
