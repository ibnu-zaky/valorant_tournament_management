import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { calcKda, calcMvpScore } from '../src/modules/tournaments/leaderboard.service'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: { findUnique: jest.fn() },
    player_match_stats: { findMany: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

beforeEach(() => jest.clearAllMocks())
afterAll(async () => { await (prisma as any).$disconnect() })

function stat(overrides: any) {
  return {
    id: overrides.id || 's1',
    match_id: overrides.match_id || overrides.id || 'm1',
    map_result_id: overrides.map_result_id ?? null,
    user_id: overrides.user_id,
    team_id: overrides.team_id || 'team-a',
    agent_played: overrides.agent_played || 'Jett',
    acs: overrides.acs,
    kills: overrides.kills,
    deaths: overrides.deaths,
    assists: overrides.assists,
    first_bloods: overrides.first_bloods ?? 0,
    kda_ratio: 0,
    mvp_score: overrides.mvp_score ?? 0,
    created_at: new Date(),
    user: { id: overrides.user_id, username: overrides.username, riot_id: overrides.riot_id },
    team: { id: overrides.team_id || 'team-a', name: overrides.team_name || 'Team A' },
  }
}

describe('GET /tournaments/:id/leaderboard', () => {
  it('returns aggregated leaderboard categories', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({ id: 't1' })
    ;(prisma.player_match_stats.findMany as jest.Mock).mockResolvedValue([
      // u1: 3 maps (qualifies for KDA), high kills/ACS
      stat({ id: 's1', user_id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', acs: 250, kills: 20, deaths: 10, assists: 5, first_bloods: 3, mvp_score: 100, team_id: 'ta', team_name: 'A' }),
      stat({ id: 's2', user_id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', acs: 200, kills: 15, deaths: 10, assists: 5, first_bloods: 1, mvp_score: 80, team_id: 'ta', team_name: 'A' }),
      stat({ id: 's3', user_id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', acs: 300, kills: 25, deaths: 10, assists: 10, first_bloods: 2, mvp_score: 120, team_id: 'ta', team_name: 'A' }),
      // u2: 2 maps (NOT eligible for highest KDA category), lower stats
      stat({ id: 's4', user_id: 'u2', username: 'Bravo', riot_id: 'Bravo#NA1', acs: 150, kills: 10, deaths: 5, assists: 2, first_bloods: 0, mvp_score: 50, team_id: 'tb', team_name: 'B' }),
      stat({ id: 's5', user_id: 'u2', username: 'Bravo', riot_id: 'Bravo#NA1', acs: 160, kills: 12, deaths: 5, assists: 3, first_bloods: 1, mvp_score: 55, team_id: 'tb', team_name: 'B' }),
      // u3: 3 maps but worse KDA than u1
      stat({ id: 's6', user_id: 'u3', username: 'Charlie', riot_id: 'Charlie#NA1', acs: 180, kills: 12, deaths: 15, assists: 3, first_bloods: 5, mvp_score: 60, team_id: 'tc', team_name: 'C' }),
      stat({ id: 's7', user_id: 'u3', username: 'Charlie', riot_id: 'Charlie#NA1', acs: 170, kills: 10, deaths: 15, assists: 2, first_bloods: 4, mvp_score: 40, team_id: 'tc', team_name: 'C' }),
      stat({ id: 's8', user_id: 'u3', username: 'Charlie', riot_id: 'Charlie#NA1', acs: 190, kills: 14, deaths: 15, assists: 4, first_bloods: 3, mvp_score: 70, team_id: 'tc', team_name: 'C' }),
    ])

    const res = await request(app).get('/tournaments/t1/leaderboard').expect(200)

    expect(res.body.success).toBe(true)
    const d = res.body.data
    // all aggregates
    expect(d.all).toHaveLength(3)
    const u1 = d.all.find((x: any) => x.user_id === 'u1')
    expect(u1.maps_played).toBe(3)
    expect(u1.total_kills).toBe(60)
    expect(u1.total_deaths).toBe(30)
    expect(u1.total_assists).toBe(20)
    expect(u1.total_first_bloods).toBe(6)
    expect(u1.avg_acs).toBe(250) // (250+200+300)/3
    expect(u1.avg_kda).toBeCloseTo((60 + 20) / 30, 4) // 2.6667
    expect(u1.max_mvp_score).toBe(120)
    expect(u1.avg_mvp_score).toBe(100)

    // top fraggers by total kills
    expect(d.top_fraggers[0].user_id).toBe('u1')
    expect(d.top_fraggers[0].total_kills).toBe(60)

    // highest_kda min 3 maps => u2 excluded
    expect(d.highest_kda.find((x: any) => x.user_id === 'u2')).toBeUndefined()
    expect(d.highest_kda[0].user_id).toBe('u1') // 2.6667 vs u3 1.0

    // most first bloods
    expect(d.most_first_bloods[0].user_id).toBe('u3')
    expect(d.most_first_bloods[0].total_first_bloods).toBe(12)

    // tournament MVP by avg_mvp_score
    expect(d.tournament_mvp.user_id).toBe('u1')
  })

  it('handles 0 deaths in KDA (divide by max(1,deaths))', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({ id: 't1' })
    ;(prisma.player_match_stats.findMany as jest.Mock).mockResolvedValue([
      stat({ id: 's1', user_id: 'u1', username: 'A', riot_id: 'A#1', acs: 200, kills: 10, deaths: 0, assists: 5, first_bloods: 0, mvp_score: 50, team_id: 'ta', team_name: 'A' }),
      stat({ id: 's2', user_id: 'u1', username: 'A', riot_id: 'A#1', acs: 200, kills: 10, deaths: 0, assists: 5, first_bloods: 0, mvp_score: 50, team_id: 'ta', team_name: 'A' }),
      stat({ id: 's3', user_id: 'u1', username: 'A', riot_id: 'A#1', acs: 200, kills: 10, deaths: 0, assists: 5, first_bloods: 0, mvp_score: 50, team_id: 'ta', team_name: 'A' }),
    ])

    const res = await request(app).get('/tournaments/t1/leaderboard').expect(200)
    const u1 = res.body.data.all[0]
    expect(u1.total_deaths).toBe(0)
    expect(u1.avg_kda).toBe(45) // (30+15)/max(1,0)
  })

  it('counts distinct map results rather than duplicate stats as maps played', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({ id: 't1' })
    ;(prisma.player_match_stats.findMany as jest.Mock).mockResolvedValue([
      stat({ id: 's1', user_id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', map_result_id: 'map-1', acs: 200, kills: 10, deaths: 5, assists: 4 }),
      stat({ id: 's2', user_id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', map_result_id: 'map-1', acs: 220, kills: 12, deaths: 6, assists: 3 }),
      stat({ id: 's3', user_id: 'u1', username: 'Alpha', riot_id: 'Alpha#NA1', map_result_id: 'map-2', acs: 240, kills: 14, deaths: 7, assists: 2 }),
    ])

    const res = await request(app).get('/tournaments/t1/leaderboard').expect(200)

    expect(res.body.data.all[0].maps_played).toBe(2)
  })

  it('returns 404 for missing tournament', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(null)
    const res = await request(app).get('/tournaments/nope/leaderboard').expect(404)
    expect(res.body.success).toBe(false)
  })

  it('returns empty categories when no stats', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({ id: 't1' })
    ;(prisma.player_match_stats.findMany as jest.Mock).mockResolvedValue([])
    const res = await request(app).get('/tournaments/t1/leaderboard').expect(200)
    expect(res.body.data.all).toEqual([])
    expect(res.body.data.top_fraggers).toEqual([])
    expect(res.body.data.highest_kda).toEqual([])
    expect(res.body.data.most_first_bloods).toEqual([])
    expect(res.body.data.tournament_mvp).toBeNull()
  })
})

describe('leaderboard formulas', () => {
  it('computes KDA and MVP_Score per spec', () => {
    expect(calcKda(10, 5, 5)).toBeCloseTo((10 + 5) / 5, 4)
    expect(calcKda(10, 0, 5)).toBeCloseTo((10 + 5) / 1, 4) // 0 deaths
    // MVP_Score = (ACS*0.4) + (Kills*2) + (Assists*1) - (Deaths*1.5) + (FirstBloods*2)
    expect(calcMvpScore(250, 20, 5, 10, 3)).toBeCloseTo((250 * 0.4) + (20 * 2) + (5 * 1) - (10 * 1.5) + (3 * 2), 4)
  })
})
