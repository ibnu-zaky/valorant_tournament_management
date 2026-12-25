import { CurrentRank, MatchStatus, TournamentStatus } from '@prisma/client'
import domain from '@valorant-tournament/shared'

describe('shared domain values', () => {
  it('matches the Prisma rank and status enums', () => {
    expect([...domain.RANKS].sort()).toEqual(Object.values(CurrentRank).sort())
    expect([...domain.MATCH_STATUSES].sort()).toEqual(Object.values(MatchStatus).sort())
    expect([...domain.TOURNAMENT_STATUSES].sort()).toEqual(Object.values(TournamentStatus).sort())
  })

  it('assigns one ordered balancing weight to every rank', () => {
    expect(Object.keys(domain.RANK_WEIGHTS).sort()).toEqual([...domain.RANKS].sort())
    expect(domain.RANKS.map((rank) => domain.RANK_WEIGHTS[rank])).toEqual(
      domain.RANKS.map((_, index) => index + 1),
    )
  })
})
