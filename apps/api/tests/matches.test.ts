import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    matches: { findUnique: jest.fn(), update: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
    activity_log: { create: jest.fn() },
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
  status: 'SCHEDULED',
  created_at: new Date(),
  updated_at: new Date(),
}

beforeEach(() => jest.clearAllMocks())
afterAll(async () => { await (prisma as any).$disconnect() })

describe('Match management', () => {
  it('GET /matches/:id returns match detail', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({
      ...baseMatch,
      team_a: { id: 'team-a', name: 'A', members: [] },
      team_b: { id: 'team-b', name: 'B', members: [] },
    })

    const res = await request(app).get('/matches/match-1').expect(200)

    expect(res.body.success).toBe(true)
    expect(res.body.data.id).toBe('match-1')
    expect(res.body.data.team_a.id).toBe('team-a')
  })

  it('PATCH /matches/:id/score sets winner and completes match', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({ ...baseMatch, status: 'LIVE' })
    ;(prisma.matches.update as jest.Mock).mockResolvedValue({
      ...baseMatch,
      team_a_score: 13,
      team_b_score: 9,
      winner_id: 'team-a',
      status: 'COMPLETED',
    })
    ;(prisma.matches.findFirst as jest.Mock).mockResolvedValue(null)
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .patch('/matches/match-1/score')
      .set('Cookie', adminAuth)
      .send({ team_a_score: 13, team_b_score: 9 })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(prisma.matches.update).toHaveBeenCalledWith({
      where: { id: 'match-1' },
      data: {
        team_a_score: 13,
        team_b_score: 9,
        winner_id: 'team-a',
        status: 'COMPLETED',
      },
    })
    expect(prisma.activity_log.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'UPDATE_MATCH_SCORE', entity_type: 'Match', entity_id: 'match-1' }),
    }))
  })

  it('rejects invalid score', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({ ...baseMatch, status: 'LIVE', best_of: 1 })
    await request(app)
      .patch('/matches/match-1/score')
      .set('Cookie', adminAuth)
      .send({ team_a_score: 14, team_b_score: 9 })
      .expect(400)
  })

  it('rejects recording a score before the match is LIVE', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({ ...baseMatch })

    await request(app)
      .patch('/matches/match-1/score')
      .set('Cookie', adminAuth)
      .send({ team_a_score: 13, team_b_score: 9 })
      .expect(400)
  })

  it('PATCH /matches/:id/status advances status', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({ ...baseMatch, status: 'SCHEDULED' })
    ;(prisma.matches.update as jest.Mock).mockResolvedValue({ ...baseMatch, status: 'VETO' })
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .patch('/matches/match-1/status')
      .set('Cookie', adminAuth)
      .send({ status: 'VETO' })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(prisma.matches.update).toHaveBeenCalledWith({
      where: { id: 'match-1' },
      data: { status: 'VETO' },
    })
    expect(prisma.activity_log.create).toHaveBeenCalled()
  })

  it('rejects backwards status transition', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({ ...baseMatch, status: 'LIVE' })
    await request(app)
      .patch('/matches/match-1/status')
      .set('Cookie', adminAuth)
      .send({ status: 'SCHEDULED' })
      .expect(400)
  })

  it('rejects skipped and invalid status transitions', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({ ...baseMatch, status: 'SCHEDULED' })

    await request(app)
      .patch('/matches/match-1/status')
      .set('Cookie', adminAuth)
      .send({ status: 'LIVE' })
      .expect(400)

    await request(app)
      .patch('/matches/match-1/status')
      .set('Cookie', adminAuth)
      .send({ status: 'NOT_A_STATUS' })
      .expect(400)
  })

  it('rejects completing a match without scores and a winner', async () => {
    (prisma.matches.findUnique as jest.Mock).mockResolvedValue({ ...baseMatch, status: 'LIVE' })

    await request(app)
      .patch('/matches/match-1/status')
      .set('Cookie', adminAuth)
      .send({ status: 'COMPLETED' })
      .expect(400)
  })

  it('rejects non-admin score/status updates', async () => {
    await request(app)
      .patch('/matches/match-1/score')
      .set('Cookie', playerAuth)
      .send({ team_a_score: 1, team_b_score: 0 })
      .expect(403)
    await request(app)
      .patch('/matches/match-1/status')
      .set('Cookie', playerAuth)
      .send({ status: 'LIVE' })
      .expect(403)
  })
})
