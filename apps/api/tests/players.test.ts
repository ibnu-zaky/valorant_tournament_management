import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    users: { findUnique: jest.fn() },
    player_match_stats: { findMany: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

beforeEach(() => jest.clearAllMocks())
afterAll(async () => { await (prisma as any).$disconnect() })

function stat(overrides: any) {
  return {
    id: overrides.id || 's1',
    match_id: overrides.match_id || 'm1',
    user_id: overrides.user_id || 'u1',
    team_id: overrides.team_id || 'ta',
    agent_played: overrides.agent_played || 'Jett',
    acs: overrides.acs ?? 200,
    kills: overrides.kills ?? 15,
    deaths: overrides.deaths ?? 10,
    assists: overrides.assists ?? 5,
    first_bloods: overrides.first_bloods ?? 1,
    kda_ratio: overrides.kda_ratio ?? 2,
    mvp_score: overrides.mvp_score ?? 80,
    created_at: overrides.created_at || new Date('2026-01-02T00:00:00Z'),
    match: overrides.match || {
      winner_id: overrides.winner_id ?? 'ta',
      created_at: new Date('2026-01-02T00:00:00Z'),
      tournament: { id: overrides.tournament_id || 't1', title: overrides.tournament_title || 'Cup' },
    },
    team: { id: overrides.team_id || 'ta', name: overrides.team_name || 'Team A' },
  }
}

describe('GET /players/:id/stats', () => {
  it('returns career totals and per-agent breakdown', async () => {
    (prisma.users.findUnique as jest.Mock).mockResolvedValue({
      id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', current_rank: 'GOLD_1', rank_weight: 10,
    })
    ;(prisma.player_match_stats.findMany as jest.Mock).mockResolvedValue([
      // Jett win
      stat({ id: 's1', agent_played: 'Jett', acs: 250, kills: 20, deaths: 10, assists: 5, first_bloods: 2, mvp_score: 100, winner_id: 'ta', team_id: 'ta' }),
      // Jett loss
      stat({ id: 's2', agent_played: 'Jett', acs: 150, kills: 10, deaths: 15, assists: 5, first_bloods: 0, mvp_score: 40, winner_id: 'tb', team_id: 'ta' }),
      // Sova win
      stat({ id: 's3', agent_played: 'Sova', acs: 200, kills: 12, deaths: 8, assists: 10, first_bloods: 1, mvp_score: 90, winner_id: 'ta', team_id: 'ta' }),
    ])

    const res = await request(app).get('/players/u1/stats').expect(200)
    expect(res.body.success).toBe(true)
    const d = res.body.data
    expect(d.player.username).toBe('Alpha')
    expect(d.totals.maps_played).toBe(3)
    expect(d.totals.wins).toBe(2)
    expect(d.totals.losses).toBe(1)
    expect(d.totals.win_rate).toBeCloseTo(2 / 3, 4)
    expect(d.totals.total_kills).toBe(42)
    expect(d.totals.total_deaths).toBe(33)
    expect(d.totals.total_assists).toBe(20)
    expect(d.totals.total_first_bloods).toBe(3)
    expect(d.totals.avg_acs).toBe(200) // (250+150+200)/3
    expect(d.totals.avg_kda).toBeCloseTo((42 + 20) / 33, 4)
    expect(d.totals.avg_mvp_score).toBeCloseTo((100 + 40 + 90) / 3, 4)

    // per-agent breakdown
    expect(d.per_agent).toHaveLength(2)
    const jett = d.per_agent.find((a: any) => a.agent === 'Jett')
    expect(jett.maps_played).toBe(2)
    expect(jett.wins).toBe(1)
    expect(jett.losses).toBe(1)
    expect(jett.win_rate).toBe(0.5)
    expect(jett.avg_acs).toBe(200)
    expect(jett.avg_kda).toBeCloseTo((30 + 10) / 25, 4)

    const sova = d.per_agent.find((a: any) => a.agent === 'Sova')
    expect(sova.maps_played).toBe(1)
    expect(sova.wins).toBe(1)
    expect(sova.losses).toBe(0)
    expect(sova.win_rate).toBe(1)
  })

  it('returns 404 for unknown player', async () => {
    (prisma.users.findUnique as jest.Mock).mockResolvedValue(null)
    const res = await request(app).get('/players/nope/stats').expect(404)
    expect(res.body.success).toBe(false)
  })

  it('returns empty totals for player with no stats', async () => {
    (prisma.users.findUnique as jest.Mock).mockResolvedValue({
      id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', current_rank: 'GOLD_1', rank_weight: 10,
    })
    ;(prisma.player_match_stats.findMany as jest.Mock).mockResolvedValue([])
    const res = await request(app).get('/players/u1/stats').expect(200)
    expect(res.body.data.totals.maps_played).toBe(0)
    expect(res.body.data.totals.avg_kda).toBe(0)
    expect(res.body.data.per_agent).toEqual([])
  })
})

describe('GET /players/:id/matches', () => {
  it('returns match history with result', async () => {
    (prisma.users.findUnique as jest.Mock).mockResolvedValue({ id: 'u1' })
    ;(prisma.player_match_stats.findMany as jest.Mock).mockResolvedValue([
      stat({
        id: 's1', match_id: 'm2', agent_played: 'Jett', acs: 260, kills: 22, deaths: 9, assists: 4,
        team_id: 'ta', team_name: 'Team A', tournament_id: 't1', tournament_title: 'Cup 1',
        created_at: new Date('2026-02-01T00:00:00Z'),
        match: { winner_id: 'ta', created_at: new Date('2026-02-01T00:00:00Z'), tournament: { id: 't1', title: 'Cup 1' } },
      }),
      stat({
        id: 's2', match_id: 'm1', agent_played: 'Sova', acs: 180, kills: 10, deaths: 14, assists: 8,
        team_id: 'ta', team_name: 'Team A', tournament_id: 't2', tournament_title: 'Cup 2',
        created_at: new Date('2026-01-01T00:00:00Z'),
        match: { winner_id: 'tb', created_at: new Date('2026-01-01T00:00:00Z'), tournament: { id: 't2', title: 'Cup 2' } },
      }),
    ])

    const res = await request(app).get('/players/u1/matches').expect(200)
    expect(res.body.success).toBe(true)
    const rows = res.body.data
    expect(rows).toHaveLength(2)
    expect(rows[0].match_id).toBe('m2')
    expect(rows[0].tournament_title).toBe('Cup 1')
    expect(rows[0].team_name).toBe('Team A')
    expect(rows[0].agent).toBe('Jett')
    expect(rows[0].acs).toBe(260)
    expect(rows[0].kills).toBe(22)
    expect(rows[0].deaths).toBe(9)
    expect(rows[0].assists).toBe(4)
    expect(rows[0].result).toBe('WIN')
    expect(rows[1].result).toBe('LOSS')
  })

  it('returns 404 for unknown player', async () => {
    (prisma.users.findUnique as jest.Mock).mockResolvedValue(null)
    await request(app).get('/players/nope/matches').expect(404)
  })
})
