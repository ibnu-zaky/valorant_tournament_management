import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'
process.env.OCR_SERVICE_URL = 'http://ocr.test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    matches: { findUnique: jest.fn(), update: jest.fn(), findFirst: jest.fn() },
    match_map_results: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    player_match_stats: { create: jest.fn(), deleteMany: jest.fn() },
    activity_log: { create: jest.fn() },
    $transaction: jest.fn(),
    $disconnect: jest.fn(),
  },
}))

const adminToken = signAccessToken({ userId: 'admin-id', role: 'ADMIN' })
const playerToken = signAccessToken({ userId: 'player-id', role: 'PLAYER' })
const adminAuth = [`access_token=${adminToken}`]
const playerAuth = [`access_token=${playerToken}`]

const baseMatch = {
  id: 'match-1',
  tournament_id: 'tour-1',
  round_number: 1,
  match_order: 1,
  team_a_id: 'team-a',
  team_b_id: 'team-b',
  team_a_score: null,
  team_b_score: null,
  winner_id: null,
  selected_maps: null,
  veto_log: null,
  best_of: 1,
  status: 'LIVE',
  created_at: new Date(),
  updated_at: new Date(),
  team_a: { id: 'team-a', name: 'A', members: [{ user: { id: 'u1', riot_id: 'Alpha#NA1', username: 'a', current_rank: 'GOLD_1', rank_weight: 10, role: 'PLAYER', created_at: new Date(), updated_at: new Date() } }] },
  team_b: { id: 'team-b', name: 'B', members: [{ user: { id: 'u2', riot_id: 'Bravo#NA1', username: 'b', current_rank: 'GOLD_1', rank_weight: 10, role: 'PLAYER', created_at: new Date(), updated_at: new Date() } }] },
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(global as any).fetch = jest.fn()
})
afterAll(async () => { await (prisma as any).$disconnect() })

describe('OCR proxy', () => {
  it('POST /matches/:id/ocr/parse proxies to worker and returns preview', async () => {
    const findUnique = prisma.matches.findUnique as jest.Mock
    const fetchMock = global.fetch as jest.Mock
    findUnique.mockResolvedValue(baseMatch)
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        team_a_score: 13,
        team_b_score: 9,
        players: [{ ign: 'Alpha', matched_ign: 'Alpha#NA1', user_id: 'u1', acs: 250, kills: 20, deaths: 15, assists: 5, first_bloods: 2, confidence: 0.9, overall_confidence: 0.88, warnings: [] }],
        overall_confidence: 0.88,
        warnings: [],
      }),
    })

    const res = await request(app)
      .post('/matches/match-1/ocr/parse')
      .set('Cookie', adminAuth)
      .send({ imageBase64: Buffer.from('fakepng').toString('base64') })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(res.body.data.team_a_score).toBe(13)
    expect(res.body.data.players[0].user_id).toBe('u1')
    expect(global.fetch).toHaveBeenCalled()
    const [url] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toContain('/api/ocr/parse-scoreboard')
  })

  it('POST /matches/:id/ocr/parse rejects non-admin', async () => {
    await request(app)
      .post('/matches/match-1/ocr/parse')
      .set('Cookie', playerAuth)
      .send({ imageBase64: 'ZmFrZQ==' })
      .expect(403)
  })

  it('POST /matches/:id/ocr/commit validates, creates stats and updates match', async () => {
    const findUnique = prisma.matches.findUnique as jest.Mock
    const transaction = prisma.$transaction as jest.Mock
    findUnique.mockResolvedValue(baseMatch)
    transaction.mockImplementation(async (fn: any) => fn({
      match_map_results: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'map-result-1' }),
        update: jest.fn(),
        findMany: jest.fn().mockResolvedValue([{ team_a_score: 13, team_b_score: 9 }]),
      },
      player_match_stats: { deleteMany: jest.fn().mockResolvedValue({}), create: jest.fn().mockResolvedValue({}) },
      matches: { update: jest.fn().mockResolvedValue({ ...baseMatch, team_a_score: 1, team_b_score: 0, winner_id: 'team-a', status: 'COMPLETED' }) },
    }))
    ;(prisma.matches.findFirst as jest.Mock).mockResolvedValue(null)
    const logCreate = prisma.activity_log.create as jest.Mock
    logCreate.mockResolvedValue({})

    const res = await request(app)
      .post('/matches/match-1/ocr/commit')
      .set('Cookie', adminAuth)
      .send({
        map_name: 'Ascent',
        team_a_score: 13,
        team_b_score: 9,
        players: [
          { user_id: 'u1', team_id: 'team-a', agent_played: 'Jett', acs: 250, kills: 20, deaths: 15, assists: 5, first_bloods: 2 },
          { user_id: 'u2', team_id: 'team-b', agent_played: 'Sova', acs: 200, kills: 15, deaths: 20, assists: 8, first_bloods: 1 },
        ],
      })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(prisma.$transaction).toHaveBeenCalled()
    expect(prisma.activity_log.create).toHaveBeenCalled()
  })

  it('keeps a best-of-three match live until a team wins enough maps', async () => {
    const findUnique = prisma.matches.findUnique as jest.Mock
    const transaction = prisma.$transaction as jest.Mock
    findUnique.mockResolvedValue({ ...baseMatch, best_of: 3 })
    transaction.mockImplementation(async (fn: any) => fn({
      match_map_results: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'map-result-1' }),
        update: jest.fn(),
        findMany: jest.fn().mockResolvedValue([{ team_a_score: 13, team_b_score: 7 }]),
      },
      player_match_stats: { deleteMany: jest.fn().mockResolvedValue({}), create: jest.fn().mockResolvedValue({}) },
      matches: { update: jest.fn().mockResolvedValue({ ...baseMatch, best_of: 3, team_a_score: 1, team_b_score: 0, winner_id: null, status: 'LIVE' }) },
    }))

    const res = await request(app)
      .post('/matches/match-1/ocr/commit')
      .set('Cookie', adminAuth)
      .send({
        map_name: 'Ascent',
        team_a_score: 13,
        team_b_score: 7,
        players: [
          { user_id: 'u1', team_id: 'team-a', agent_played: 'Jett', acs: 250, kills: 20, deaths: 15, assists: 5, first_bloods: 2 },
          { user_id: 'u2', team_id: 'team-b', agent_played: 'Sova', acs: 200, kills: 15, deaths: 20, assists: 8, first_bloods: 1 },
        ],
      })
      .expect(200)

    expect(res.body.data.match_completed).toBe(false)
    expect(res.body.data.team_a_score).toBe(1)
    expect(res.body.data.team_b_score).toBe(0)
  })

  it('POST /matches/:id/ocr/commit rejects invalid payload', async () => {
    const findUnique = prisma.matches.findUnique as jest.Mock
    findUnique.mockResolvedValue(baseMatch)
    await request(app)
      .post('/matches/match-1/ocr/commit')
      .set('Cookie', adminAuth)
      .send({ team_a_score: 99, team_b_score: 1, players: [] })
      .expect(400)
  })
})
