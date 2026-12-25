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
    registrations: { create: jest.fn(), findFirst: jest.fn() },
    users: { findUnique: jest.fn() },
    $transaction: jest.fn(),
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

beforeEach(() => {
  jest.resetAllMocks()
  ;(prisma.$transaction as jest.Mock).mockImplementation((callback) =>
    callback({
      teams: prisma.teams,
      team_members: prisma.team_members,
      users: prisma.users,
      registrations: prisma.registrations,
    })
  )
})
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
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    })

    it('rejects an unknown roster member before opening the transaction', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
        ...mockTournament,
        registration_mode: 'HYBRID',
      })
      ;(prisma.users.findUnique as jest.Mock)
        .mockResolvedValueOnce(mockUser)
        .mockResolvedValueOnce(null)

      await request(app)
        .post('/registration/tourney-id/register/party')
        .set('Cookie', authHeaders(token))
        .send({
          member_riot_ids: ['Missing#TAG', 'P2#TAG', 'P3#TAG', 'P4#TAG', 'P5#TAG'],
          sub_riot_ids: [],
        })
        .expect(400)

      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('rejects a roster member already registered in this tournament', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
        ...mockTournament,
        registration_mode: 'HYBRID',
      })
      ;(prisma.users.findUnique as jest.Mock).mockResolvedValue(mockUser)
      ;(prisma.team_members.findFirst as jest.Mock).mockResolvedValue({ id: 'existing-member' })

      await request(app)
        .post('/registration/tourney-id/register/party')
        .set('Cookie', authHeaders(token))
        .send({
          member_riot_ids: ['P1#TAG', 'P2#TAG', 'P3#TAG', 'P4#TAG', 'P5#TAG'],
          sub_riot_ids: [],
        })
        .expect(400)

      expect(prisma.$transaction).not.toHaveBeenCalled()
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
      ;(prisma.registrations.create as jest.Mock).mockResolvedValue({
        id: 'registration-id',
        rank_weight: mockUser.rank_weight,
      })

      const res = await request(app)
        .post('/registration/tourney-id/register/solo')
        .set('Cookie', authHeaders(token))
        .send({ riot_id: 'Captain#TAG' })
        .expect(201)

      expect(res.body.success).toBe(true)
      expect(prisma.registrations.create).toHaveBeenCalledWith({
        data: {
          tournament_id: 'tourney-id',
          user_id: mockUser.id,
          type: 'SOLO',
          duo_partner_id: null,
          rank_weight: mockUser.rank_weight,
        },
      })
    })

    it('rejects a Riot ID that does not belong to the authenticated user', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.users.findUnique as jest.Mock).mockResolvedValue(mockUser)

      await request(app)
        .post('/registration/tourney-id/register/solo')
        .set('Cookie', authHeaders(token))
        .send({ riot_id: 'Other#TAG' })
        .expect(400)
    })

    it('rejects duplicate registration', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.users.findUnique as jest.Mock).mockResolvedValue(mockUser)
      ;(prisma.registrations.findFirst as jest.Mock).mockResolvedValue({ id: 'existing-registration' })

      await request(app)
        .post('/registration/tourney-id/register/solo')
        .set('Cookie', authHeaders(token))
        .send({ riot_id: 'Captain#TAG' })
        .expect(400)
    })

    it('rejects registration when the tournament is closed', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
        ...mockTournament,
        status: 'COMPLETED',
      })

      await request(app)
        .post('/registration/tourney-id/register/solo')
        .set('Cookie', authHeaders(token))
        .send({ riot_id: 'Captain#TAG' })
        .expect(400)
    })

    it('persists duo registration with the authenticated user rank', async () => {
      const partner = { ...mockUser, id: '22222222-2222-2222-2222-222222222222', riot_id: 'Partner#TAG' }
      ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.users.findUnique as jest.Mock)
        .mockResolvedValueOnce(mockUser)
        .mockResolvedValueOnce(partner)
      ;(prisma.registrations.findFirst as jest.Mock).mockResolvedValue(null)
      ;(prisma.team_members.findFirst as jest.Mock).mockResolvedValue(null)
      ;(prisma.registrations.create as jest.Mock).mockResolvedValue({ id: 'duo-registration' })

      await request(app)
        .post('/registration/tourney-id/register/solo')
        .set('Cookie', authHeaders(token))
        .send({ riot_id: 'Captain#TAG', duo_partner_riot_id: 'Partner#TAG' })
        .expect(201)

      expect(prisma.registrations.create).toHaveBeenCalledWith({
        data: {
          tournament_id: 'tourney-id',
          user_id: mockUser.id,
          type: 'DUO',
          duo_partner_id: partner.id,
          rank_weight: mockUser.rank_weight,
        },
      })
    })
  })

  describe('GET /registration/:id/registration-status', () => {
    it('returns status', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.teams.findFirst as jest.Mock).mockResolvedValue(null)
      ;(prisma.team_members.findFirst as jest.Mock).mockResolvedValue(null)
      ;(prisma.registrations.findFirst as jest.Mock).mockResolvedValue(null)

      const res = await request(app)
        .get('/registration/tourney-id/registration-status')
        .set('Cookie', authHeaders(token))
        .expect(200)

      expect(res.body.success).toBe(true)
    })

    it('returns persisted solo registration status', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.teams.findFirst as jest.Mock).mockResolvedValue(null)
      ;(prisma.team_members.findFirst as jest.Mock).mockResolvedValue(null)
      ;(prisma.registrations.findFirst as jest.Mock).mockResolvedValue({
        id: 'registration-id',
        type: 'SOLO',
        rank_weight: 10,
      })

      const res = await request(app)
        .get('/registration/tourney-id/registration-status')
        .set('Cookie', authHeaders(token))
        .expect(200)

      expect(res.body.data.is_solo).toBe(true)
      expect(res.body.data.registration_id).toBe('registration-id')
      expect(res.body.data.rank_weight).toBe(10)
    })
  })
})