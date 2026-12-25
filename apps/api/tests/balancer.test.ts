import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: { findUnique: jest.fn() },
    teams: { create: jest.fn() },
    team_members: { create: jest.fn() },
    users: { findUnique: jest.fn() },
    activity_log: { create: jest.fn() },
    $transaction: jest.fn(),
    $disconnect: jest.fn(),
  },
}))

import { prisma } from '../src/lib/prisma'

const userIds = [
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222',
  '33333333-3333-3333-3333-333333333333',
  '44444444-4444-4444-4444-444444444444',
  '55555555-5555-5555-5555-555555555555',
]

const mockTournament = { id: 'tourney-id', title: 'T', status: 'OPEN' }

function authHeaders(token: string) {
  return [`access_token=${token}`]
}

const token = signAccessToken({ userId: 'admin-id', role: 'ADMIN' })

beforeEach(() => {
  jest.clearAllMocks()
  ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
  ;(prisma.$transaction as jest.Mock).mockImplementation((callback) =>
    callback({ teams: prisma.teams, team_members: prisma.team_members })
  )
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe('Balancer endpoints', () => {
  it('creates balanced teams from registrants', async () => {
    const registrants = userIds.map((uid, i) => ({
      userId: uid,
      riotId: `P${i + 1}#TAG`,
    }))
    ;(prisma.users.findUnique as jest.Mock).mockImplementation(({ where }: any) => {
      const index = registrants.findIndex(({ userId }) => userId === where.id)
      const registrant = registrants[index]
      return Promise.resolve({
        id: where.id,
        username: 'captain',
        riot_id: registrant.riotId,
        rank_weight: index + 1,
      })
    })
    ;(prisma.teams.create as jest.Mock).mockResolvedValue({ id: 'team-id' })
    ;(prisma.team_members.create as jest.Mock).mockResolvedValue({ id: 'member-id' })

    const res = await request(app)
      .post('/tournaments/tourney-id/balance')
      .set('Cookie', authHeaders(token))
      .send({ registrants })
      .expect(201)

    expect(res.body.success).toBe(true)
    expect(res.body.data.teams.length).toBe(1)
    expect(res.body.data.teams[0].avgRankWeight).toBe(3)
    expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    expect(prisma.team_members.create).toHaveBeenCalledTimes(5)
    expect(
      (prisma.team_members.create as jest.Mock).mock.calls.map(([call]) => call.data.is_substitute)
    ).toEqual([false, false, false, false, false])
  })

  it('rejects insufficient registrants', async () => {
    const registrants = userIds.slice(0, 3).map((uid, i) => ({
      userId: uid,
      riotId: `P${i+1}#TAG`,
      rank: 'IRON_1' as any,
    }))

    await request(app)
      .post('/tournaments/tourney-id/balance')
      .set('Cookie', authHeaders(token))
      .send({ registrants })
      .expect(400)
  })

  it('rejects Riot IDs that do not match persisted user accounts', async () => {
    (prisma.users.findUnique as jest.Mock).mockResolvedValue({
      id: userIds[0],
      username: 'captain',
      riot_id: 'Actual#TAG',
      rank_weight: 10,
    })

    await request(app)
      .post('/tournaments/tourney-id/balance')
      .set('Cookie', authHeaders(token))
      .send({
        registrants: userIds.map((userId, index) => ({
          userId,
          riotId: `P${index + 1}#TAG`,
        })),
      })
      .expect(400)

    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('balances 10 registrants into 2 distinct teams of 5', async () => {
    const registrants = Array.from({ length: 10 }, (_, i) => ({
      userId: `${String(i + 1).padStart(8, '0')}-0000-4000-8000-000000000000`,
      riotId: `P${i + 1}#TAG`,
    }))
    ;(prisma.users.findUnique as jest.Mock).mockImplementation(async ({ where }: any) => {
      const registrant = registrants.find(({ userId }) => userId === where.id)!
      return { id: where.id, username: 'captain', riot_id: registrant.riotId, rank_weight: 10 }
    })
    ;(prisma.teams.create as jest.Mock).mockImplementation(async ({ data }: any) => ({
      id: `team-${data.captain_id}`,
      name: data.name,
      captain_id: data.captain_id,
    }))
    ;(prisma.team_members.create as jest.Mock).mockResolvedValue({ id: 'member-id' })

    const res = await request(app)
      .post('/tournaments/tourney-id/balance')
      .set('Cookie', authHeaders(token))
      .send({ registrants })
      .expect(201)

    const teams = res.body.data.teams
    expect(teams).toHaveLength(2)
    for (const team of teams) {
      expect(team.members).toHaveLength(5)
    }
    const allMembers = teams.flatMap((t: any) => t.members.map((m: any) => m.userId))
    expect(new Set(allMembers).size).toBe(10)
    const avgs = teams.map((t: any) => t.avgRankWeight)
    expect(Math.abs(avgs[0] - avgs[1])).toBeLessThan(10)
  })

  it('balances 15 registrants into 3 distinct teams of 5', async () => {
    const registrants = Array.from({ length: 15 }, (_, i) => ({
      userId: `${String(i + 1).padStart(8, '0')}-0000-4000-8000-000000000000`,
      riotId: `P${i + 1}#TAG`,
    }))
    ;(prisma.users.findUnique as jest.Mock).mockImplementation(async ({ where }: any) => {
      const registrant = registrants.find(({ userId }) => userId === where.id)!
      return { id: where.id, username: 'captain', riot_id: registrant.riotId, rank_weight: 10 }
    })
    ;(prisma.teams.create as jest.Mock).mockImplementation(async ({ data }: any) => ({
      id: `team-${data.captain_id}`,
      name: data.name,
      captain_id: data.captain_id,
    }))
    ;(prisma.team_members.create as jest.Mock).mockResolvedValue({ id: 'member-id' })

    const res = await request(app)
      .post('/tournaments/tourney-id/balance')
      .set('Cookie', authHeaders(token))
      .send({ registrants })
      .expect(201)

    const teams = res.body.data.teams
    expect(teams).toHaveLength(3)
    for (const team of teams) {
      expect(team.members).toHaveLength(5)
    }
    const allMembers = teams.flatMap((t: any) => t.members.map((m: any) => m.userId))
    expect(new Set(allMembers).size).toBe(15)
    const avgs = teams.map((t: any) => t.avgRankWeight)
    expect(Math.max(...avgs) - Math.min(...avgs)).toBeLessThan(10)
  })

  it('rejects non-admin', async () => {
    const playerToken = signAccessToken({ userId: 'player', role: 'PLAYER' })
    await request(app)
      .post('/tournaments/tourney-id/balance')
      .set('Cookie', [`access_token=${playerToken}`])
      .send({ registrants: [] })
      .expect(403)
  })
})