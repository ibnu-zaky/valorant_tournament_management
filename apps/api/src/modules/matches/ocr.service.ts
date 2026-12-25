import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { MatchStatus } from '@prisma/client'
import { advanceWinner } from '../bracket/bracket.service'

type OcrPlayerPreview = {
  ign?: string | null
  matched_ign?: string | null
  user_id?: string | number | null
  confidence?: number
  overall_confidence?: number
  acs?: number | null
  kills?: number | null
  deaths?: number | null
  assists?: number | null
  first_bloods?: number | null
  kda?: number
  warnings?: string[]
}

export type OcrParseResult = {
  team_a_score: number
  team_b_score: number
  players: OcrPlayerPreview[]
  overall_confidence: number
  warnings: string[]
}

export type OcrCommitPlayer = {
  user_id: string
  team_id: string
  agent_played: string
  acs: number
  kills: number
  deaths: number
  assists: number
  first_bloods: number
}

export type OcrCommitBody = {
  map_name: string
  team_a_score: number
  team_b_score: number
  players: OcrCommitPlayer[]
}

function asInt(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    throw new HttpError(400, `Invalid ${name}`)
  }
  return v
}

function asFloat(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new HttpError(400, `Invalid ${name}`)
  }
  return v
}

export async function parseMatchOcr(matchId: string, imageBase64: string): Promise<OcrParseResult & { match_id: string; expected_igns: string[] }> {
  const match = await prisma.matches.findUnique({
    where: { id: matchId },
    include: {
      team_a: { include: { members: { include: { user: true } } } },
      team_b: { include: { members: { include: { user: true } } } },
    },
  }) as any
  if (!match) throw new HttpError(404, 'Match not found')
  if (!match.team_a || !match.team_b) throw new HttpError(400, 'Match teams not set')
  if (!imageBase64 || typeof imageBase64 !== 'string') throw new HttpError(400, 'imageBase64 required')

  const expectedPlayers = [...(match.team_a.members || []), ...(match.team_b.members || [])].map((m: any) => ({
    user_id: m.user.id,
    ign: m.user.riot_id,
    team_id: m.team_id,
  }))
  const expectedIgns = expectedPlayers.map((p: any) => p.ign)

  const buf = Buffer.from(imageBase64.replace(/^data:.*;base64,/, ''), 'base64')
  if (!buf.length) throw new HttpError(400, 'Invalid image')

  const form = new FormData()
  form.append('file', new Blob([buf], { type: 'image/png' }), 'scoreboard.png')
  form.append('expected_igns', JSON.stringify(expectedPlayers))

  const ocrUrl = (process.env.OCR_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '')
  let resp: Response
  try {
    resp = await fetch(`${ocrUrl}/api/ocr/parse-scoreboard`, { method: 'POST', body: form })
  } catch (e: any) {
    throw new HttpError(502, `OCR service unavailable: ${e?.message || 'fetch failed'}`)
  }
  const data = await resp.json().catch(() => ({}))
  if (!resp.ok) {
    throw new HttpError(502, `OCR parse failed: ${(data as any)?.detail || resp.status}`)
  }
  return { match_id: matchId, expected_igns: expectedIgns, ...(data as OcrParseResult) }
}

function calcKda(k: number, d: number, a: number) {
  return Number((((k + a) / Math.max(1, d))).toFixed(4))
}
function calcMvp(acs: number, k: number, a: number, d: number, fb: number) {
  return Number(((acs * 0.4) + (k * 2) + (a * 1) - (d * 1.5) + (fb * 2)).toFixed(4))
}

export async function commitMatchOcr(matchId: string, body: OcrCommitBody) {
  const match = await prisma.matches.findUnique({
    where: { id: matchId },
    include: { team_a: { include: { members: { include: { user: true } } } }, team_b: { include: { members: { include: { user: true } } } } },
  }) as any
  if (!match) throw new HttpError(404, 'Match not found')
  if (match.status !== MatchStatus.LIVE) {
    throw new HttpError(400, 'Match must be LIVE before committing a result')
  }
  if (!match.team_a_id || !match.team_b_id) throw new HttpError(400, 'Match teams not set')
  const mapName = typeof body.map_name === 'string' ? body.map_name.trim() : ''
  if (!mapName || mapName.length > 50) throw new HttpError(400, 'Invalid map_name')

  const teamAScore = asInt(body.team_a_score, 'team_a_score', 0, 13)
  const teamBScore = asInt(body.team_b_score, 'team_b_score', 0, 13)
  if (teamAScore === teamBScore) throw new HttpError(400, 'Invalid scores')

  if (!Array.isArray(body.players) || body.players.length === 0) {
    throw new HttpError(400, 'players required')
  }

  const memberUserId = (m: any): string => m.user_id ?? m.user?.id
  const allowedUserIds = new Set<string>([...(match.team_a?.members || []), ...(match.team_b?.members || [])].map(memberUserId))
  const allowedTeamIds = new Set<string>([match.team_a_id, match.team_b_id])
  const seen = new Set<string>()

  const rows = body.players.map((p, idx) => {
    if (!p || typeof p !== 'object') throw new HttpError(400, `Invalid player at ${idx}`)
    const user_id = String(p.user_id || '')
    const team_id = String(p.team_id || '')
    const agent_played = String(p.agent_played || '').trim()
    if (!user_id || !allowedUserIds.has(user_id)) throw new HttpError(400, `Invalid user_id at ${idx}`)
    if (!team_id || !allowedTeamIds.has(team_id)) throw new HttpError(400, `Invalid team_id at ${idx}`)
    if (!agent_played) throw new HttpError(400, `Invalid agent_played at ${idx}`)
    if (seen.has(user_id)) throw new HttpError(400, `Duplicate user_id ${user_id}`)
    seen.add(user_id)

    const acs = asFloat(p.acs, 'acs', 0, 500)
    const kills = asInt(p.kills, 'kills', 0, 50)
    const deaths = asInt(p.deaths, 'deaths', 0, 50)
    const assists = asInt(p.assists, 'assists', 0, 50)
    const first_bloods = asInt(p.first_bloods, 'first_bloods', 0, 10)

    const belongsA = (match.team_a?.members || []).some((m: any) => memberUserId(m) === user_id)
    const belongsB = (match.team_b?.members || []).some((m: any) => memberUserId(m) === user_id)
    if ((team_id === match.team_a_id && !belongsA) || (team_id === match.team_b_id && !belongsB)) {
      throw new HttpError(400, `Player/team mismatch at ${idx}`)
    }

    return {
      match_id: matchId,
      user_id,
      team_id,
      agent_played,
      acs,
      kills,
      deaths,
      assists,
      first_bloods,
      kda_ratio: calcKda(kills, deaths, assists),
      mvp_score: calcMvp(acs, kills, assists, deaths, first_bloods),
    }
  })

  const result = await prisma.$transaction(async (tx) => {
    const existingMapResult = await tx.match_map_results.findFirst({
      where: { match_id: matchId, map_name: mapName },
      select: { id: true },
    })
    const mapResult = existingMapResult
      ? await tx.match_map_results.update({
          where: { id: existingMapResult.id },
          data: { team_a_score: teamAScore, team_b_score: teamBScore },
        })
      : await tx.match_map_results.create({
          data: {
            match_id: matchId,
            map_name: mapName,
            team_a_score: teamAScore,
            team_b_score: teamBScore,
          },
        })

    await tx.player_match_stats.deleteMany({ where: { map_result_id: mapResult.id } })
    for (const row of rows) {
      await tx.player_match_stats.create({ data: { ...row, map_result_id: mapResult.id } })
    }

    const mapResults = await tx.match_map_results.findMany({
      where: { match_id: matchId },
      select: { team_a_score: true, team_b_score: true },
    })
    const teamASeriesScore = mapResults.filter((map) => map.team_a_score > map.team_b_score).length
    const teamBSeriesScore = mapResults.filter((map) => map.team_b_score > map.team_a_score).length
    const seriesWinsRequired = Math.ceil(match.best_of / 2)
    const completed = teamASeriesScore >= seriesWinsRequired || teamBSeriesScore >= seriesWinsRequired
    const winner_id = completed
      ? teamASeriesScore > teamBSeriesScore
        ? match.team_a_id
        : match.team_b_id
      : null
    const updated = await tx.matches.update({
      where: { id: matchId },
      data: {
        team_a_score: teamASeriesScore,
        team_b_score: teamBSeriesScore,
        winner_id,
        status: completed ? MatchStatus.COMPLETED : MatchStatus.LIVE,
      },
    })
    return {
      updated,
      stats_count: rows.length,
      match_completed: completed,
      team_a_score: teamASeriesScore,
      team_b_score: teamBSeriesScore,
    }
  })

  if (result.match_completed && result.updated.winner_id) {
    await advanceWinner({ ...match, winner_id: result.updated.winner_id })
  }

  return result
}
