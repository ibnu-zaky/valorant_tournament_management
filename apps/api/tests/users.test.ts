import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    users: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $disconnect: jest.fn(),
  },
}))

const mockUser = {
  id: 'mock-user-id',
  username: 'testuser',
  email: 'test@example.com',
  password_hash: 'never-return-this',
  riot_id: 'TestUser#1234',
  current_rank: 'GOLD_1',
  rank_weight: 10,
  role: 'PLAYER',
  created_at: new Date(),
  updated_at: new Date(),
}

function authHeaders(token: string) {
  return [`access_token=${token}`]
}

function genToken(userId: string = 'mock-user-id', role: string = 'PLAYER') {
  return signAccessToken({ userId, role })
}

const fakeAccessToken = genToken()

describe('Users endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  describe('GET /users/me', () => {
    it('returns user profile', async () => {
      (prisma.users.findUnique as jest.Mock).mockResolvedValue(mockUser)

      const res = await request(app)
        .get('/users/me')
        .set('Cookie', authHeaders(fakeAccessToken))
        .expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.rank_weight).toBe(10)
      // email tidak terterjes di response (dijadikan rahasia)
      expect(res.body.data.email).toBeUndefined()
      expect(res.body.data.password_hash).toBeUndefined()
    })

    it('rejects missing token', async () => {
      await request(app).get('/users/me').expect(401)
    })
  })

  describe('PATCH /users/me', () => {
    it('updates username and email', async () => {
      const updated = { ...mockUser, username: 'newname', email: 'new@example.com' }
      ;(prisma.users.findUnique as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
      ;(prisma.users.update as jest.Mock).mockResolvedValue(updated)

      const res = await request(app)
        .patch('/users/me')
        .set('Cookie', authHeaders(fakeAccessToken))
        .send({ username: 'newname', email: 'new@example.com' })
        .expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.username).toBe('newname')
      expect(res.body.data.password_hash).toBeUndefined()
    })

    it('rejects duplicate email', async () => {
      (prisma.users.findUnique as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'other-id', email: 'taken@example.com' })

      await request(app)
        .patch('/users/me')
        .set('Cookie', authHeaders(fakeAccessToken))
        .send({ email: 'taken@example.com' })
        .expect(409)
    })

    it('validates input', async () => {
      await request(app)
        .patch('/users/me')
        .set('Cookie', authHeaders(fakeAccessToken))
        .send({ username: 'ab' })
        .expect(400)
    })
  })

  describe('PATCH /users/me/rank', () => {
    it('updates rank and rank_weight', async () => {
      const updated = { ...mockUser, current_rank: 'PLATINUM_3', rank_weight: 15 }
      ;(prisma.users.update as jest.Mock).mockResolvedValue(updated)

      const res = await request(app)
        .patch('/users/me/rank')
        .set('Cookie', authHeaders(fakeAccessToken))
        .send({ current_rank: 'PLATINUM_3' })
        .expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.current_rank).toBe('PLATINUM_3')
      expect(res.body.data.rank_weight).toBe(15)
      expect(res.body.data.password_hash).toBeUndefined()
    })

    it('rejects invalid rank', async () => {
      await request(app)
        .patch('/users/me/rank')
        .set('Cookie', authHeaders(fakeAccessToken))
        .send({ current_rank: 'DIAMOND_99' })
        .expect(400)
    })
  })
})