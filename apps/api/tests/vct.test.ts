import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: { findUnique: jest.fn(), update: jest.fn() },
    matches: { create: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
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

describe('VCT Hybrid generation', () => {
  it('generates VCT Hybrid for 8 teams (2 groups) with GSL + double elim playoff', async () => {
    const teams = makeTeams(8)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'VCT_HYBRID', teams,
    })
    ;(prisma.matches.create as jest.Mock).mockImplementation(async ({ data }: any) => ({ id: `m-${data.round_number}-${data.match_order}`, ...data }))
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', auth)
      .send({})
      .expect(201)

    expect(res.body.success).toBe(true)
    expect(res.body.data.totalGroups).toBe(2)
    expect(res.body.data.groups).toHaveLength(2)
    expect(res.body.data.totalGroupMatches).toBe(10) // 5 per group * 2
    expect(res.body.data.advancingTeams).toBe(4)
    // playoff: 4 teams => size 4, upper 3 + lower 2 + gf+reset 2 = 7
    expect(res.body.data.playoff.matches).toBe(7)
    expect(res.body.data.totalMatches).toBe(17)

    const calls = (prisma.matches.create as jest.Mock).mock.calls.map((c: any[]) => c[0].data)
    // GSL group matches have stage GSL
    const gsl = calls.filter((m: any) => m.veto_log?.stage === 'GSL')
    expect(gsl).toHaveLength(10)
    // Each group has 5 GSL matches
    const groupA = gsl.filter((m: any) => m.veto_log.group === 'Group A')
    const groupB = gsl.filter((m: any) => m.veto_log.group === 'Group B')
    expect(groupA).toHaveLength(5)
    expect(groupB).toHaveLength(5)
    // Opening matches have teams assigned
    const openings = gsl.filter((m: any) => m.round_number === 1)
    expect(openings).toHaveLength(4)
    for (const o of openings) {
      expect(o.team_a_id).toBeTruthy()
      expect(o.team_b_id).toBeTruthy()
    }
    // Winners/losers/decider placeholders (round 2,3) have null teams
    const placeholders = gsl.filter((m: any) => m.round_number > 1)
    expect(placeholders).toHaveLength(6)
    for (const p of placeholders) {
      expect(p.team_a_id).toBeNull()
      expect(p.team_b_id).toBeNull()
    }

    // Playoff matches exist
    const playoff = calls.filter((m: any) => m.veto_log?.stage === 'PLAYOFF')
    expect(playoff.length).toBe(7)
    const upper = playoff.filter((m: any) => m.veto_log.bracket === 'UPPER')
    const lower = playoff.filter((m: any) => m.veto_log.bracket === 'LOWER')
    const gf = playoff.filter((m: any) => m.veto_log.bracket === 'GRAND_FINAL')
    expect(upper.length).toBe(3)
    expect(lower.length).toBe(2)
    expect(gf.length).toBe(2)
  })

  it('generates VCT for 16 teams (4 groups) with cross-group pairings', async () => {
    const teams = makeTeams(16)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'VCT_HYBRID', teams,
    })
    ;(prisma.matches.create as jest.Mock).mockImplementation(async ({ data }: any) => ({ id: `m-${data.round_number}-${data.match_order}`, ...data }))
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    const res = await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', auth)
      .send({})
      .expect(201)

    expect(res.body.success).toBe(true)
    expect(res.body.data.totalGroups).toBe(4)
    expect(res.body.data.groups).toHaveLength(4)
    expect(res.body.data.totalGroupMatches).toBe(20) // 5 * 4
    expect(res.body.data.advancingTeams).toBe(8)

    // Cross-group pairings: A1 vs D2, B1 vs C2, C1 vs B2, D1 vs A2
    expect(res.body.data.pairings).toEqual([
      { teamA: { group: 'Group A', pos: '1st' }, teamB: { group: 'Group D', pos: '2nd' } },
      { teamA: { group: 'Group B', pos: '1st' }, teamB: { group: 'Group C', pos: '2nd' } },
      { teamA: { group: 'Group C', pos: '1st' }, teamB: { group: 'Group B', pos: '2nd' } },
      { teamA: { group: 'Group D', pos: '1st' }, teamB: { group: 'Group A', pos: '2nd' } },
    ])

    // 8-team double elim playoff: upper 7 + lower 6 + gf+reset 2 = 15
    expect(res.body.data.playoff.matches).toBe(15)
    expect(res.body.data.playoff.upperRounds).toBe(3)
    expect(res.body.data.playoff.lowerRounds).toBe(4)
    expect(res.body.data.totalMatches).toBe(35)

    const calls = (prisma.matches.create as jest.Mock).mock.calls.map((c: any[]) => c[0].data)
    const gsl = calls.filter((m: any) => m.veto_log?.stage === 'GSL')
    expect(gsl).toHaveLength(20)
  })

  it('rejects team count not multiple of 4', async () => {
    const teams = makeTeams(6)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'VCT_HYBRID', teams,
    })
    await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', auth)
      .send({})
      .expect(400)
  })

  it('rejects team count over 32', async () => {
    const teams = makeTeams(36)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'VCT_HYBRID', teams,
    })
    await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', auth)
      .send({})
      .expect(400)
  })

  it('rejects non-VCT_HYBRID format', async () => {
    const teams = makeTeams(8)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'KNOCKOUT_SINGLE', teams,
    })
    await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', auth)
      .send({})
      .expect(400)
  })

  it('rejects non-admin', async () => {
    const playerToken = signAccessToken({ userId: 'p1', role: 'PLAYER' })
    await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', [`access_token=${playerToken}`])
      .send({})
      .expect(403)
  })

  it('rejects when tournament not open', async () => {
    const teams = makeTeams(8)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'COMPLETED', format: 'VCT_HYBRID', teams,
    })
    await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', auth)
      .send({})
      .expect(400)
  })

  it('logs activity on generation', async () => {
    const teams = makeTeams(8)
    ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      id: 'tour-1', status: 'OPEN', format: 'VCT_HYBRID', teams,
    })
    ;(prisma.matches.create as jest.Mock).mockImplementation(async ({ data }: any) => ({ id: `m-${data.match_order}`, ...data }))
    ;(prisma.activity_log.create as jest.Mock).mockResolvedValue({})

    await request(app)
      .post('/tournaments/tour-1/generate-vct')
      .set('Cookie', auth)
      .send({})
      .expect(201)

    expect(prisma.activity_log.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        user_id: 'admin-id',
        action: 'GENERATE_VCT',
        entity_type: 'Tournament',
        entity_id: 'tour-1',
      }),
    }))
  })
})
