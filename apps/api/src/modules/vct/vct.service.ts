import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { MatchStatus } from '@prisma/client'

type Team = { id: string; name: string; avg_rank_weight: number }

export async function generateVCT(tournamentId: string, userId: string) {
  const tournament = await prisma.tournaments.findUnique({
    where: { id: tournamentId },
    include: { teams: true },
  })
  if (!tournament) throw new HttpError(404, 'Tournament not found')
  if (tournament.status !== 'OPEN') throw new HttpError(400, 'Tournament is not open')
  if (tournament.format !== 'VCT_HYBRID') throw new HttpError(400, 'Tournament is not VCT Hybrid format')

  const teams = (tournament.teams as Team[])
    .map((t) => ({ id: t.id, name: t.name, avg_rank_weight: t.avg_rank_weight }))
    .sort((a, b) => b.avg_rank_weight - a.avg_rank_weight)

  if (teams.length === 0) throw new HttpError(400, 'No teams registered for tournament')
  if (teams.length % 4 !== 0) {
    throw new HttpError(400, `Team count ${teams.length} is not a multiple of 4. VCT Hybrid requires teams in multiples of 4 (4,8,12,16,20,24,28,32).`)
  }
  if (teams.length > 32) throw new HttpError(400, `Team count ${teams.length} exceeds maximum of 32`)

  // GSL groups of 4
  const groupCount = teams.length / 4
  const groups: { name: string; teams: Team[] }[] = []
  for (let g = 0; g < groupCount; g++) {
    const name = `Group ${String.fromCharCode(65 + g)}`
    const slice = teams.slice(g * 4, g * 4 + 4)
    groups.push({ name, teams: slice })
  }

  // GSL: 5 matches per group (M1 opening, M2 opening, M3 winners, M4 losers, M5 decider)
  let matchOrder = 0
  const groupMatchIds: Record<string, { m1: string; m2: string; m3: string; m4: string; m5: string }> = {}

  for (const g of groups) {
    const [t1, t2, t3, t4] = g.teams
    const mk = (rn: number, a: string | null, b: string | null, label: string) =>
      prisma.matches.create({
        data: {
          tournament_id: tournamentId,
          round_number: rn,
          match_order: ++matchOrder,
          team_a_id: a,
          team_b_id: b,
          team_a_score: null,
          team_b_score: null,
          winner_id: null,
          status: MatchStatus.SCHEDULED,
          veto_log: { stage: 'GSL', group: g.name, label } as any,
        },
      })
    const m1 = await mk(1, t1.id, t2.id, 'opening_1')
    const m2 = await mk(1, t3.id, t4.id, 'opening_2')
    const m3 = await mk(2, null, null, 'winners')
    const m4 = await mk(2, null, null, 'losers')
    const m5 = await mk(3, null, null, 'decider')
    groupMatchIds[g.name] = { m1: m1.id, m2: m2.id, m3: m3.id, m4: m4.id, m5: m5.id }
  }

  // Playoff: double elimination. Top 2 per group advance. Cross-group 1st vs 2nd.
  const advancingCount = groupCount * 2
  const playoffSize = 2 ** Math.ceil(Math.log2(advancingCount))
  const playoffRounds = Math.log2(playoffSize)

  // Cross-group pairings: Group A 1st vs last Group 2nd, etc.
  const pairings: { teamA: { group: string; pos: '1st' | '2nd' }; teamB: { group: string; pos: '1st' | '2nd' } }[] = []
  for (let i = 0; i < groupCount; i++) {
    const j = (groupCount - 1 - i + groupCount) % groupCount
    pairings.push({
      teamA: { group: groups[i].name, pos: '1st' },
      teamB: { group: groups[j].name, pos: '2nd' },
    })
  }

  // Upper bracket round 1 (placeholders; teams filled when GSL resolves)
  for (let i = 0; i < playoffSize / 2; i++) {
    await prisma.matches.create({
      data: {
        tournament_id: tournamentId,
        round_number: 10 + 1,
        match_order: ++matchOrder,
        team_a_id: null,
        team_b_id: null,
        team_a_score: null,
        team_b_score: null,
        winner_id: null,
        status: MatchStatus.SCHEDULED,
        veto_log: { stage: 'PLAYOFF', bracket: 'UPPER', round: 1 } as any,
      },
    })
  }
  // Upper remaining
  let upperCount = playoffSize / 4
  for (let r = 2; r <= playoffRounds; r++) {
    for (let i = 0; i < upperCount; i++) {
      await prisma.matches.create({
        data: {
          tournament_id: tournamentId,
          round_number: 10 + r,
          match_order: ++matchOrder,
          team_a_id: null,
          team_b_id: null,
          team_a_score: null,
          team_b_score: null,
          winner_id: null,
          status: MatchStatus.SCHEDULED,
          veto_log: { stage: 'PLAYOFF', bracket: 'UPPER', round: r } as any,
        },
      })
    }
    upperCount = Math.floor(upperCount / 2)
  }
  // Lower bracket
  const lowerRounds = 2 * (playoffRounds - 1)
  let lbCount = playoffSize / 4
  for (let r = 1; r <= lowerRounds; r++) {
    for (let i = 0; i < lbCount; i++) {
      await prisma.matches.create({
        data: {
          tournament_id: tournamentId,
          round_number: 10 + playoffRounds + r,
          match_order: ++matchOrder,
          team_a_id: null,
          team_b_id: null,
          team_a_score: null,
          team_b_score: null,
          winner_id: null,
          status: MatchStatus.SCHEDULED,
          veto_log: { stage: 'PLAYOFF', bracket: 'LOWER', round: r } as any,
        },
      })
    }
    if (r % 2 === 0) lbCount = Math.max(1, Math.floor(lbCount / 2))
  }
  // Grand final + reset
  for (let i = 0; i < 2; i++) {
    await prisma.matches.create({
      data: {
        tournament_id: tournamentId,
        round_number: 10 + playoffRounds + lowerRounds + 1 + i,
        match_order: ++matchOrder,
        team_a_id: null,
        team_b_id: null,
        team_a_score: null,
        team_b_score: null,
        winner_id: null,
        status: MatchStatus.SCHEDULED,
        veto_log: { stage: 'PLAYOFF', bracket: 'GRAND_FINAL', reset: i === 1 } as any,
      },
    })
  }

  const totalGroupMatches = groupCount * 5
  const playoffMatches = matchOrder - totalGroupMatches

  await prisma.activity_log.create({
    data: {
      user_id: userId,
      action: 'GENERATE_VCT',
      entity_type: 'Tournament',
      entity_id: tournamentId,
      metadata_json: { groupCount, groups: groups.map((g) => g.name), totalMatches: matchOrder, advancingTeams: advancingCount },
    },
  })

  return {
    groups: groups.map((g) => ({ name: g.name, teamIds: g.teams.map((t) => t.id) })),
    groupMatches: groupMatchIds,
    pairings,
    totalGroups: groupCount,
    totalGroupMatches,
    advancingTeams: advancingCount,
    playoff: { upperRounds: playoffRounds, lowerRounds, matches: playoffMatches },
    totalMatches: matchOrder,
  }
}
