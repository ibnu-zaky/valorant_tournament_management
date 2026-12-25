import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'

export type LeaderboardEntry = {
  user_id: string
  username: string
  riot_id: string
  team_id: string
  team_name: string
  maps_played: number
  total_acs: number
  avg_acs: number
  total_kills: number
  total_deaths: number
  total_assists: number
  total_first_bloods: number
  avg_kda: number
  max_mvp_score: number
  avg_mvp_score: number
}

export type LeaderboardResponse = {
  top_fraggers: LeaderboardEntry[]
  highest_kda: LeaderboardEntry[]
  most_first_bloods: LeaderboardEntry[]
  tournament_mvp: LeaderboardEntry | null
  all: LeaderboardEntry[]
}

function round4(n: number): number {
  return Number(n.toFixed(4))
}

export function calcKda(kills: number, deaths: number, assists: number): number {
  return round4((kills + assists) / Math.max(1, deaths))
}

export function calcMvpScore(acs: number, kills: number, assists: number, deaths: number, firstBloods: number): number {
  return round4((acs * 0.4) + (kills * 2) + (assists * 1) - (deaths * 1.5) + (firstBloods * 2))
}

export async function getTournamentLeaderboard(tournamentId: string): Promise<LeaderboardResponse> {
  const tournament = await prisma.tournaments.findUnique({ where: { id: tournamentId }, select: { id: true } })
  if (!tournament) throw new HttpError(404, 'Tournament not found')

  const stats = await prisma.player_match_stats.findMany({
    where: { match: { tournament_id: tournamentId } },
    include: {
      user: { select: { id: true, username: true, riot_id: true } },
      team: { select: { id: true, name: true } },
    },
  })

  const byUser = new Map<string, {
    user_id: string
    username: string
    riot_id: string
    team_id: string
    team_name: string
    maps_played: number
    total_acs: number
    total_kills: number
    total_deaths: number
    total_assists: number
    total_first_bloods: number
    max_mvp_score: number
    total_mvp_score: number
    map_ids: Set<string>
  }>()

  for (const s of stats) {
    const key = s.user_id
    const mapId = s.map_result_id ?? s.match_id
    const prev = byUser.get(key)
    if (!prev) {
      byUser.set(key, {
        user_id: s.user_id,
        username: s.user.username,
        riot_id: s.user.riot_id,
        team_id: s.team_id,
        team_name: s.team.name,
        maps_played: 1,
        total_acs: s.acs,
        total_kills: s.kills,
        total_deaths: s.deaths,
        total_assists: s.assists,
        total_first_bloods: s.first_bloods,
        max_mvp_score: s.mvp_score,
        total_mvp_score: s.mvp_score,
        map_ids: new Set([mapId]),
      })
    } else {
      prev.map_ids.add(mapId)
      prev.maps_played = prev.map_ids.size
      prev.total_acs += s.acs
      prev.total_kills += s.kills
      prev.total_deaths += s.deaths
      prev.total_assists += s.assists
      prev.total_first_bloods += s.first_bloods
      prev.max_mvp_score = Math.max(prev.max_mvp_score, s.mvp_score)
      prev.total_mvp_score += s.mvp_score
      // keep last seen team name/id for display
      prev.team_id = s.team_id
      prev.team_name = s.team.name
    }
  }

  const all: LeaderboardEntry[] = Array.from(byUser.values()).map((p) => ({
    user_id: p.user_id,
    username: p.username,
    riot_id: p.riot_id,
    team_id: p.team_id,
    team_name: p.team_name,
    maps_played: p.maps_played,
    total_acs: round4(p.total_acs),
    avg_acs: round4(p.total_acs / Math.max(1, p.maps_played)),
    total_kills: p.total_kills,
    total_deaths: p.total_deaths,
    total_assists: p.total_assists,
    total_first_bloods: p.total_first_bloods,
    avg_kda: calcKda(p.total_kills, p.total_deaths, p.total_assists),
    max_mvp_score: round4(p.max_mvp_score),
    avg_mvp_score: round4(p.total_mvp_score / Math.max(1, p.maps_played)),
  }))

  const top_fraggers = [...all].sort((a, b) => b.total_kills - a.total_kills || b.avg_acs - a.avg_acs)
  const highest_kda = [...all]
    .filter((p) => p.maps_played >= 3)
    .sort((a, b) => b.avg_kda - a.avg_kda || b.total_kills - a.total_kills)
  const most_first_bloods = [...all].sort((a, b) => b.total_first_bloods - a.total_first_bloods || b.total_kills - a.total_kills)
  const mvpSorted = [...all].sort((a, b) => b.avg_mvp_score - a.avg_mvp_score || b.avg_acs - a.avg_acs)
  const tournament_mvp = mvpSorted[0] ?? null

  return { top_fraggers, highest_kda, most_first_bloods, tournament_mvp, all }
}
