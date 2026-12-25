import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: { findUnique: jest.fn() },
    teams: { create: jest.fn(), findFirst: jest.fn() },
    team_members: { create: jest.fn(), findFirst: jest.fn() },
    tournament_registrations: { create: jest.fn(), findUnique: jest.fn() },
    users: { findUnique: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

const mockUser = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'captain',
  email: 'c@t.com',
  riot_id: 'Captain#TAG',
  current_rank: 'GOLD_1',
  rank_weight: 10,
  role: 'PLAYER',
  created_at: new Date(),
  updated_at: new Date(),
}

const mockTournament = {
  id: 'tourney-id',
  title: 'T',
  status: 'OPEN',
  registration_mode: 'SOLO_DUO_BALANCED',
}

function authHeaders(token: string) {
  return [`access_token=${token}`]
}

const token = signAccessToken({ userId: '11111111-1111-1111-1111-111111111111', role: 'PLAYER' })

beforeEach(() => jest.clearAllMocks())
afterAll(async () => {
  await prisma.$disconnect()
})

describe('Registration endpoints', () => {
  describe('POST /registration/:id/register/party', () => {
    it('registers a party in HYBRID mode', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
        ...mockTournament,
        registration_mode: 'HYBRID',
      })
      ;(prisma.users.findUnique as jest.Mock).mockResolvedValue(mockUser)
      ;(prisma.teams.create as jest.Mock).mockResolvedValue({ id: 'team-id' })
      ;(prisma.team_members.create as jest.Mock).mockResolvedValue({ id: 'member-id' })

      const res = await request(app)
        .post('/registration/tourney-id/register/party')
        .set('Cookie', authHeaders(token))
        .send({
          member_riot_ids: ['P1#TAG', 'P2#TAG', 'P3#TAG', 'P4#TAG', 'P5#TAG'],
          sub_riot_ids: [],
        })
        .expect(201)

      expect(res.body.success).toBe(true)
      expect(prisma.users.findUnique).toHaveBeenCalledWith({
        where: { id: '11111111-1111-1111-1111-111111111111' },
      })
    })

    it('rejects party registration in SOLO_DUO_BALANCED mode', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)

      await request(app)
        .post('/registration/tourney-id/register/party')
        .set('Cookie', authHeaders(token))
        .send({
          member_riot_ids: ['P1#TAG', 'P2#TAG', 'P3#TAG', 'P4#TAG', 'P5#TAG'],
          sub_riot_ids: [],
        })
        .expect(400)
    })
  })

  describe('POST /registration/:id/register/solo', () => {
    it('registers solo', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.users.findUnique as jest.Mock).mockResolvedValue(mockUser)

      const res = await request(app)
        .post('/registration/tourney-id/register/solo')
        .set('Cookie', authHeaders(token))
        .send({ riot_id: 'Captain#TAG' })
        .expect(201)

      expect(res.body.success).toBe(true)
    })
  })

  describe('GET /registration/:id/registration-status', () => {
    it('returns status', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.teams.findFirst as jest.Mock).mockResolvedValue(null)
      ;(prisma.team_members.findFirst as jest.Mock).mockResolvedValue(null)

      const res = await request(app)
        .get('/registration/tourney-id/registration-status')
        .set('Cookie', authHeaders(token))
        .expect(200)

      expect(res.body.success).toBe(true)
    })
  })
})