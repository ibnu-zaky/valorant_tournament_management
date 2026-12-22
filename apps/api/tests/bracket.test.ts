import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: { findUnique: jest.fn(), update: jest.fn() },
    matches: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    teams: { findMany: jest.fn() },
    activity_log: { create: jest.fn() },
    $transaction: jest.fn(),
    $disconnect: jest.fn(),
  },
}))

const adminToken = signAccessToken({ userId: 'admin-id', role: 'ADMIN' })
const auth = [`access_token=${adminToken}`]

function makeTeams(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i + 1}`,
    name: `Team ${i + 1}`,
    tournament_id: 'tour-1',
    captain_id: `u${i + 1}`,
    avg_rank_weight: 100 - i * 5,
    group_name: null,
  }))
}

beforeEach(() => jest.clearAllMocks())
afterAll(async () => { await (prisma as any).$disconnect() })

describe('Bracket generation', () => {
  it('generates single-elim bracket for 4 teams (power of 2)', async () => {
    const teams = makeTeams(4)
    // eslint-disable-next-line no-unexpected-multiline
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'KNOCKOUT_SINGLE', teams,
    })
    ;(prisma.matches.create as jest.Mock).mockImplementation(async ({ data }: any) => ({ id: `m-${data.round_number}-${data.match_order}`, ...data }))
    ;(prisma.tournaments.update as jest.Mock).mockResolvedValue({})
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .post('/tournaments/tour-1/generate-bracket')
      .set('Cookie', auth)
      .send({})
      .expect(201)

    expect(res.body.success).toBe(true)
    expect(res.body.data.matches).toBe(3)
    expect(res.body.data.rounds).toBe(2)

    const calls = (prisma.matches.create as jest.Mock).mock.calls.map((c: any[]) => c[0].data)
    // round 1: 2 matches, round 2: 1 match
    expect(calls.filter((m: any) => m.round_number === 1)).toHaveLength(2)
    expect(calls.filter((m: any) => m.round_number === 2)).toHaveLength(1)
    // seeding: 1 vs 4, 2 vs 3
    const r1 = calls.filter((m: any) => m.round_number === 1).sort((a: any,b: any)=>a.match_order-b.match_order)
    expect(r1[0].team_a_id).toBe('t1')
    expect(r1[0].team_b_id).toBe('t3')
    expect(r1[1].team_a_id).toBe('t4')
    expect(r1[1].team_b_id).toBe('t2')
  })

  it('generates single-elim bracket for 8 teams', async () => {
    const teams = makeTeams(8)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'KNOCKOUT_SINGLE', teams,
    })
    ;(prisma.matches.create as jest.Mock).mockImplementation(async ({ data }: any) => ({ id: `m-${data.round_number}-${data.match_order}`, ...data }))
    ;(prisma.tournaments.update as jest.Mock).mockResolvedValue({})
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .post('/tournaments/tour-1/generate-bracket')
      .set('Cookie', auth)
      .send({})
      .expect(201)

    expect(res.body.data.matches).toBe(7)
    expect(res.body.data.rounds).toBe(3)
  })

  it('handles bye for non-power-of-2 (6 teams -> 8 bracket)', async () => {
    const teams = makeTeams(6)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'KNOCKOUT_SINGLE', teams,
    })
    ;(prisma.matches.create as jest.Mock).mockImplementation(async ({ data }: any) => ({ id: `m-${data.round_number}-${data.match_order}`, ...data }))
    ;(prisma.tournaments.update as jest.Mock).mockResolvedValue({})
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .post('/tournaments/tour-1/generate-bracket')
      .set('Cookie', auth)
      .send({})
      .expect(201)

    const calls = (prisma.matches.create as jest.Mock).mock.calls.map((c: any[]) => c[0].data)
    const r1 = calls.filter((m: any) => m.round_number === 1)
    expect(r1).toHaveLength(4) // 8-slot bracket => 4 round-1 slots
    const byes = r1.filter((m: any) => !m.team_a_id || !m.team_b_id)
    expect(byes.length).toBe(2)
    // top 2 seeds get byes
    const byeWinners = byes.map((m: any) => m.winner_id).sort()
    expect(byeWinners).toEqual(['t1', 't2'])
    // bye matches completed
    for (const b of byes) expect(b.status).toBe('COMPLETED')
  })

  it('generates double-elim bracket for 8 teams', async () => {
    const teams = makeTeams(8)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'KNOCKOUT_DOUBLE', teams,
    })
    ;(prisma.matches.create as jest.Mock).mockImplementation(async ({ data }: any) => ({ id: `m-${data.round_number}-${data.match_order}-${data.bracket || 'U'}`, ...data }))
    ;(prisma.tournaments.update as jest.Mock).mockResolvedValue({})
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .post('/tournaments/tour-1/generate-bracket')
      .set('Cookie', auth)
      .send({})
      .expect(201)

    expect(res.body.success).toBe(true)
    // upper 7 + lower 6 + grand final 1 + reset 1 = 15
    expect(res.body.data.matches).toBe(15)
    expect(res.body.data.upperRounds).toBe(3)
    expect(res.body.data.lowerRounds).toBe(4)
  })


  it('advances winner into next-round match slot on score submission', async () => {
    const match = {
      id: 'match-1', tournament_id: 'tour-1', round_number: 1, match_order: 1,
      team_a_id: 't1', team_b_id: 't8', team_a_score: null, team_b_score: null,
      winner_id: null, status: 'SCHEDULED', best_of: 1,
    }
    const nextMatch = {
      id: 'match-2', tournament_id: 'tour-1', round_number: 2, match_order: 1,
      team_a_id: null, team_b_id: null,
    }
    ;(prisma.matches.findUnique as jest.Mock).mockResolvedValue(match)
    ;(prisma.matches.update as jest.Mock).mockResolvedValue({ ...match, winner_id: 't1', status: 'COMPLETED' })
    ;(prisma.matches.findFirst as jest.Mock).mockResolvedValue(nextMatch)

    const res = await request(app)
      .post('/matches/match-1/score')
      .set('Cookie', auth)
      .send({ team_a_score: 2, team_b_score: 0 })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(prisma.matches.update).toHaveBeenCalledWith({
      where: { id: 'match-2' },
      data: { team_a_id: 't1' },
    })
  })

  it('rejects non-admin', async () => {
    const playerToken = signAccessToken({ userId: 'p1', role: 'PLAYER' })
    await request(app)
      .post('/tournaments/tour-1/generate-bracket')
      .set('Cookie', [`access_token=${playerToken}`])
      .send({})
      .expect(403)
  })

  it('rejects when not enough teams', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'KNOCKOUT_SINGLE', teams: makeTeams(1),
    })
    await request(app)
      .post('/tournaments/tour-1/generate-bracket')
      .set('Cookie', auth)
      .send({})
      .expect(400)
  })
})
