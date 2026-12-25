import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'

export interface TeamStanding {
  id: string
  name: string
  tournament_id: string
  points: number
  wins: number
  draws: number
  losses: number
  rounds_won: number
  rounds_lost: number
  round_differential: number
  head_to_head: Array<{ opponent_id: string; score: number }>
}

export async function generateLeague(tournamentId: string, double = false) {
  const tournament = await prisma.tournaments.findUnique({
    where: { id: tournamentId },
    include: { teams: true },
  })
  if (!tournament) {
    throw new HttpError(404, 'Tournament not found')
  }
  if (tournament.status !== 'OPEN') {
    throw new HttpError(400, 'Tournament is not open')
  }
  if (tournament.format !== 'LEAGUE') {
    throw new HttpError(400, 'Tournament is not a League format')
  }
  const existingMatch = await prisma.matches.findFirst({
    where: { tournament_id: tournamentId },
    select: { id: true },
  })
  if (existingMatch) {
    throw new HttpError(400, 'League schedule already exists')
  }

  const teams = tournament.teams.filter((t) => t.group_name === null)
  if (teams.length < 2) {
    throw new HttpError(400, 'Need at least 2 teams for league')
  }

  // Round-robin circle algorithm
  const matchRounds = generateRoundRobin(teams, double)

  let matchOrder = 0
  for (let round = 0; round < matchRounds.length; round++) {
    const roundMatches = matchRounds[round]
    for (const [teamA, teamB] of roundMatches) {
      await prisma.matches.create({
        data: {
          tournament_id: tournamentId,
          round_number: round + 1,
          match_order: matchOrder++,
          team_a_id: teamA.id,
          team_b_id: teamB.id,
          team_a_score: null,
          team_b_score: null,
          winner_id: null,
          status: 'SCHEDULED',
        },
      })
    }
  }

  return { rounds: matchRounds.length, matches: matchOrder }
}

function generateRoundRobin(teams: any[], double = false): any[][][] {
  const n = teams.length
  const isOdd = n % 2 !== 0
  const working = isOdd ? [...teams, { id: 'bye', name: 'Bye' }] : [...teams]
  const m = working.length

  const rounds: any[][] = []

  for (let r = 0; r < m - 1; r++) {
    const pairings: [any, any][] = []
    for (let i = 0; i < m / 2; i++) {
      // Home/away alternation on double round robin
      const teamA = working[i]
      const teamB = working[m - 1 - i]
      const pair = (double && r % 2 === 1) ? [teamB, teamA] : [teamA, teamB]
      pairings.push(pair as [any, any])
    }
    rounds.push(pairings)

    // Rotate: keep first element fixed, rotate rest
    working.splice(1, 0, working.pop()!)
  }

  let baseRounds = rounds
  if (isOdd) {
    baseRounds = rounds.map((round) =>
      round.filter(([a, b]) => a.id !== 'bye' && b.id !== 'bye')
    )
  }

  if (double) {
    // Generate second half with home/away reversed
    const secondRounds = baseRounds.map((round) =>
      round.map(([a, b]) => [b, a] as [any, any])
    )
    return [...baseRounds, ...secondRounds]
  }

  return baseRounds
}

export async function calculateStandings(tournamentId: string) {
  const matches = await prisma.matches.findMany({
    where: { tournament_id: tournamentId },
    include: {
      team_a: true,
      team_b: true,
      winner: true,
    },
  })

  const teamIds = new Set<string>()
  matches.forEach((m) => {
    if (m.team_a_id) teamIds.add(m.team_a_id)
    if (m.team_b_id) teamIds.add(m.team_b_id)
  })

  const standings: Record<string, TeamStanding> = {}
  teamIds.forEach((id) => {
    standings[id] = {
      id,
      name: '',
      tournament_id: tournamentId,
      points: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      rounds_won: 0,
      rounds_lost: 0,
      round_differential: 0,
      head_to_head: [],
    }
  })

  // Fill names
  const teams = await prisma.teams.findMany({ where: { tournament_id: tournamentId } })
  teams.forEach((t) => { if (standings[t.id]) standings[t.id].name = t.name })

  matches.forEach((m) => {
    if (m.status !== 'COMPLETED' || !m.winner_id) return

    const sa = m.team_a_score ?? 0
    const sb = m.team_b_score ?? 0
    const ta = m.team_a_id
    const tb = m.team_b_id
    const w = m.winner_id
    if (!ta || !tb) return

    const a = standings[ta]
    const b = standings[tb]
    if (!a || !b) return

    a.rounds_won += sa
    a.rounds_lost += sb
    b.rounds_won += sb
    b.rounds_lost += sa

    if (w === ta) {
      a.points += 3
      a.wins += 1
      b.losses += 1
    } else if (w === tb) {
      b.points += 3
      b.wins += 1
      a.losses += 1
    } else {
      a.points += 1
      b.points += 1
      a.draws += 1
      b.draws += 1
    }

    // Head to head
    a.head_to_head.push({ opponent_id: tb, score: w === ta ? 3 : w === tb ? 0 : 1 })
    b.head_to_head.push({ opponent_id: ta, score: w === ta ? 0 : w === tb ? 3 : 1 })
  })

  Object.values(standings).forEach((s) => {
    s.round_differential = s.rounds_won - s.rounds_lost
  })

  const headToHeadScore = new Map<string, number>()
  const teamsByPoints = new Map<number, TeamStanding[]>()
  for (const standing of Object.values(standings)) {
    const group = teamsByPoints.get(standing.points) ?? []
    group.push(standing)
    teamsByPoints.set(standing.points, group)
  }
  for (const tiedTeams of teamsByPoints.values()) {
    if (tiedTeams.length < 2) continue
    const tiedTeamIds = new Set(tiedTeams.map(({ id }) => id))
    for (const standing of tiedTeams) {
      const score = standing.head_to_head
        .filter(({ opponent_id }) => tiedTeamIds.has(opponent_id))
        .reduce((sum, result) => sum + result.score, 0)
      headToHeadScore.set(standing.id, score)
    }
  }

  // Sort by points, round differential, then head-to-head within tied points.
  const sorted = Object.values(standings).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    if (b.round_differential !== a.round_differential) return b.round_differential - a.round_differential
    const h2hA = headToHeadScore.get(a.id) ?? 0
    const h2hB = headToHeadScore.get(b.id) ?? 0
    return h2hB - h2hA
  })

  return sorted
}