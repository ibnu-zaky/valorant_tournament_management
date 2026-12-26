import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    teams: { count: jest.fn() },
    matches: { count: jest.fn() },
    activity_log: { create: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

const mockTournament = {
  id: 'mock-tournament-id',
  title: 'Test Tournament',
  description: 'A test tournament',
  format: 'KNOCKOUT_SINGLE',
  registration_mode: 'SOLO_DUO_BALANCED',
  rules_json: {},
  status: 'OPEN',
  created_at: new Date(),
  updated_at: new Date(),
}

function authHeaders(token: string) {
  return [`access_token=${token}`]
}

function genToken(userId = 'admin-id', role = 'ADMIN') {
  return signAccessToken({ userId, role })
}

const adminToken = genToken()

describe('Tournaments endpoints', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    ;(prisma.teams.count as jest.Mock).mockResolvedValue(2)
    ;(prisma.matches.count as jest.Mock).mockResolvedValue(0)
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  describe('POST /tournaments', () => {
    it('creates a tournament', async () => {
      (prisma.tournaments.create as jest.Mock).mockResolvedValue(mockTournament)

      const res = await request(app)
        .post('/tournaments')
        .set('Cookie', authHeaders(adminToken))
        .send({
          title: 'Test Tournament',
          format: 'KNOCKOUT_SINGLE',
          registration_mode: 'SOLO_DUO_BALANCED',
        })
        .expect(201)

      expect(res.body.success).toBe(true)
      expect(res.body.data.title).toBe('Test Tournament')
    })

    it('rejects non-admin', async () => {
      const playerToken = signAccessToken({ userId: 'player', role: 'PLAYER' })
      await request(app)
        .post('/tournaments')
        .set('Cookie', [`access_token=${playerToken}`])
        .send({
          title: 'Test',
          format: 'KNOCKOUT_SINGLE',
          registration_mode: 'SOLO_DUO_BALANCED',
        })
        .expect(403)
    })
  })

  describe('GET /tournaments', () => {
    it('lists tournaments', async () => {
      (prisma.tournaments.findMany as jest.Mock).mockResolvedValue([mockTournament])

      const res = await request(app).get('/tournaments').expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data).toHaveLength(1)
    })

    it('allows players to list tournaments', async () => {
      const playerToken = genToken('player-id', 'PLAYER')
      ;(prisma.tournaments.findMany as jest.Mock).mockResolvedValue([mockTournament])

      const res = await request(app)
        .get('/tournaments')
        .set('Cookie', authHeaders(playerToken))
        .expect(200)

      expect(res.body.data).toHaveLength(1)
    })

    it('filters by status', async () => {
      (prisma.tournaments.findMany as jest.Mock).mockResolvedValue([mockTournament])

      await request(app).get('/tournaments').query({ status: 'OPEN' }).expect(200)

      expect(prisma.tournaments.findMany).toHaveBeenCalledWith({
        where: { status: 'OPEN' },
        orderBy: { created_at: 'desc' },
      })
    })
  })

  describe('GET /tournaments/:id', () => {
    it('returns tournament', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)

      const res = await request(app).get(`/tournaments/${mockTournament.id}`).expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.id).toBe(mockTournament.id)
    })

    it('allows players to view tournament details', async () => {
      const playerToken = genToken('player-id', 'PLAYER')
      ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)

      const res = await request(app)
        .get(`/tournaments/${mockTournament.id}`)
        .set('Cookie', authHeaders(playerToken))
        .expect(200)

      expect(res.body.data.id).toBe(mockTournament.id)
    })

    it('returns 404 for non-existent', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(null)

      await request(app).get('/tournaments/non-existent').expect(404)
    })
  })

  describe('PATCH /tournaments/:id', () => {
    it('updates tournament', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.tournaments.update as jest.Mock).mockResolvedValue({ ...mockTournament, title: 'Updated Title' })

      const res = await request(app)
        .patch(`/tournaments/${mockTournament.id}`)
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ title: 'Updated Title' })
        .expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.title).toBe('Updated Title')
    })
  })

  describe('PATCH /tournaments/:id/status', () => {
    it('updates status from OPEN to ONGOING', async () => {
      const updated = { ...mockTournament, status: 'ONGOING' }
      ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.tournaments.update as jest.Mock).mockResolvedValue(updated)

      const res = await request(app)
        .patch('/tournaments/mock-tournament-id/status')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ status: 'ONGOING' })
        .expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.status).toBe('ONGOING')
    })

    it('rejects backward status transition', async () => {
      const ongoingTournament = { ...mockTournament, status: 'ONGOING' }
      ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(ongoingTournament)

      await request(app)
        .patch('/tournaments/mock-tournament-id/status')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ status: 'OPEN' })
        .expect(400)
    })

    it('rejects skipped and invalid status transitions', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)

      await request(app)
        .patch('/tournaments/mock-tournament-id/status')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ status: 'COMPLETED' })
        .expect(400)

      await request(app)
        .patch('/tournaments/mock-tournament-id/status')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ status: 'NOT_A_STATUS' })
        .expect(400)
    })

    it('requires teams before starting and finished matches before completion', async () => {
      (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue(mockTournament)
      ;(prisma.teams.count as jest.Mock).mockResolvedValue(1)

      await request(app)
        .patch('/tournaments/mock-tournament-id/status')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ status: 'ONGOING' })
        .expect(400)

      ;(prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
        ...mockTournament,
        status: 'ONGOING',
      })
      ;(prisma.matches.count as jest.Mock).mockResolvedValue(1)

      await request(app)
        .patch('/tournaments/mock-tournament-id/status')
        .set('Cookie', [`access_token=${adminToken}`])
        .send({ status: 'COMPLETED' })
        .expect(400)
    })
  })
})