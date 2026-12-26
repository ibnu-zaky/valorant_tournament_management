import request from 'supertest'
import app from '../src/app'
import * as bcryptMod from '../src/lib/bcrypt'
import { prisma } from '../src/lib/prisma'
import { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from '../src/lib/jwt'

jest.mock('../src/lib/bcrypt', () => ({
  hashPassword: jest.fn().mockResolvedValue('hashed'),
  comparePasswords: jest.fn().mockResolvedValue(true),
}))

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    users: {
      findUnique: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    $disconnect: jest.fn(),
  },
}))

// Set required env vars
process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long!!!'
process.env.NODE_ENV = 'test'

const testUser = {
  username: 'testuser',
  email: 'test@example.com',
  password: 'password123',
  riot_id: 'TestUser#1234',
  current_rank: 'GOLD_1' as const,
}

const mockCreatedUser = {
  id: 'mock-user-id',
  username: testUser.username,
  email: testUser.email,
  password_hash: 'hashed',
  riot_id: testUser.riot_id,
  current_rank: 'GOLD_1',
  rank_weight: 10,
  role: 'PLAYER' as const,
  created_at: new Date(),
  updated_at: new Date(),
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(prisma.users.findUnique as jest.Mock).mockResolvedValue(null)
  ;(prisma.users.create as jest.Mock).mockResolvedValue(mockCreatedUser)
})

afterAll(async () => {
  await prisma.$disconnect()
})

describe('Auth endpoints', () => {
  describe('POST /auth/register', () => {
    it('registers a new user and returns auth cookies without exposing tokens', async () => {
      const res = await request(app)
        .post('/auth/register')
        .send(testUser)
        .expect(201)

      expect(res.body.success).toBe(true)
      expect(res.body.data.user.username).toBe(testUser.username)
      expect(res.body.data.user.email).toBe(testUser.email)
      expect(res.body.data.user.riot_id).toBe(testUser.riot_id)
      expect(res.body.data.user.password_hash).toBeUndefined()
      expect(res.body.data.accessToken).toBeUndefined()
      expect(res.body.data.refreshToken).toBeUndefined()
      expect(res.headers['set-cookie']).toBeDefined()
      const cookies = res.headers['set-cookie'] as string[]
      expect(cookies.join(';')).toContain('access_token=')
      expect(cookies.join(';')).toContain('refresh_token=')
      expect(cookies).toHaveLength(2)
      for (const cookie of cookies) {
        expect(cookie).toContain('HttpOnly')
        expect(cookie).toContain('SameSite=Lax')
      }
      expect(prisma.users.create).toHaveBeenCalledWith({
        data: {
          username: testUser.username,
          email: testUser.email,
          password_hash: 'hashed',
          riot_id: testUser.riot_id,
          current_rank: 'GOLD_1',
          rank_weight: 10,
          role: 'PLAYER',
        },
      })
    })

    it('rejects duplicate email', async () => {
      (prisma.users.findUnique as jest.Mock).mockResolvedValueOnce({ id: 'other-id' })

      await request(app)
        .post('/auth/register')
        .send({ ...testUser, username: 'otheruser' })
        .expect(409)
    })

    it('rejects duplicate riot_id', async () => {
      (prisma.users.findUnique as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'other-id' })

      await request(app)
        .post('/auth/register')
        .send({ ...testUser, email: 'other@example.com' })
        .expect(409)
    })

    it('validates required fields', async () => {
      await request(app)
        .post('/auth/register')
        .send({ username: 'ab' })
        .expect(400)
    })
  })

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      jest.spyOn(bcryptMod, 'hashPassword').mockResolvedValue('hashed')
    })

    it('logs in with correct credentials and sets cookies', async () => {
      (prisma.users.findUnique as jest.Mock).mockResolvedValueOnce({
        ...mockCreatedUser,
        password_hash: 'hashed',
      })

      const res = await request(app)
        .post('/auth/login')
        .send({ email: testUser.email, password: testUser.password })
        .expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.user.email).toBe(testUser.email)
      expect(res.body.data.user.password_hash).toBeUndefined()
      expect(res.body.data.accessToken).toBeUndefined()
      expect(res.body.data.refreshToken).toBeUndefined()
      expect(res.headers['set-cookie']).toBeDefined()
    })

    it('rejects wrong password', async () => {
      (prisma.users.findUnique as jest.Mock).mockResolvedValueOnce({
        ...mockCreatedUser,
        password_hash: 'hashed',
      })
      ;(jest.spyOn(bcryptMod, 'comparePasswords') as jest.Mock).mockResolvedValueOnce(false)

      await request(app)
        .post('/auth/login')
        .send({ email: testUser.email, password: 'wrongpassword' })
        .expect(401)
    })

    it('rejects non-existent user', async () => {
      (prisma.users.findUnique as jest.Mock).mockResolvedValueOnce(null)

      await request(app)
        .post('/auth/login')
        .send({ email: 'nonexistent@example.com', password: 'password123' })
        .expect(401)
    })
  })

  describe('GET /auth/me', () => {
    let accessToken: string

    beforeAll(async () => {
      (prisma.users.findUnique as jest.Mock).mockResolvedValueOnce(mockCreatedUser)

      const res = await request(app)
        .post('/auth/login')
        .send({ email: testUser.email, password: testUser.password })
      const accessCookie = (res.headers['set-cookie'] as string[])
        .find((cookie) => cookie.startsWith('access_token='))
      accessToken = accessCookie?.split(';', 1)[0].slice('access_token='.length) ?? ''
    })

    it('returns user with valid token', async () => {
      (prisma.users.findUnique as jest.Mock).mockResolvedValueOnce(mockCreatedUser)

      const res = await request(app)
        .get('/auth/me')
        .set('Cookie', [`access_token=${accessToken}`])
        .expect(200)

      expect(res.body.success).toBe(true)
      // email tidak dikirim ke client
      expect(res.body.data.email).toBeUndefined()
      expect(res.body.data.password_hash).toBeUndefined()
    })

    it('rejects missing token', async () => {
      await request(app).get('/auth/me').expect(401)
    })

    it('rejects invalid token', async () => {
      await request(app)
        .get('/auth/me')
        .set('Cookie', ['access_token=invalid.token.here'])
        .expect(401)
    })
  })

  describe('POST /auth/refresh', () => {
    it('issues new access token with valid refresh cookie', async () => {
      const refreshToken = signRefreshToken({ userId: 'mock-user-id', role: 'PLAYER' })
      const res = await request(app)
        .post('/auth/refresh')
        .set('Cookie', [`refresh_token=${refreshToken}`])
        .expect(200)

      expect(res.body.success).toBe(true)
      expect(res.body.data.accessToken).toBeUndefined()
      expect(res.body.data.refreshed).toBe(true)
      expect(res.headers['set-cookie']).toBeDefined()
      expect(res.headers['set-cookie'][0]).toContain('access_token=')
    })

    it('rejects missing refresh token', async () => {
      await request(app).post('/auth/refresh').expect(401)
    })

    it('rejects access token used as refresh token', async () => {
      const accessToken = signAccessToken({ userId: 'mock-user-id', role: 'PLAYER' })
      await request(app)
        .post('/auth/refresh')
        .set('Cookie', [`refresh_token=${accessToken}`])
        .expect(401)
    })

    it('rejects invalid refresh token', async () => {
      await request(app)
        .post('/auth/refresh')
        .set('Cookie', ['refresh_token=invalid.token.here'])
        .expect(401)
    })
  })

  describe('token type separation', () => {
    it('verifyAccessToken rejects refresh tokens', () => {
      const refresh = signRefreshToken({ userId: 'u1', role: 'PLAYER' })
      expect(verifyAccessToken(refresh)).toBeNull()
    })

    it('verifyRefreshToken rejects access tokens', () => {
      const access = signAccessToken({ userId: 'u1', role: 'PLAYER' })
      expect(verifyRefreshToken(access)).toBeNull()
    })

    it('rate-limits repeated login attempts', async () => {
      const statuses: number[] = []
      for (let attempt = 0; attempt < 7; attempt++) {
        const response = await request(app)
          .post('/auth/login')
          .send({ email: 'unknown@example.com', password: 'wrong-password' })
        statuses.push(response.status)
      }

      expect(statuses.slice(0, 6)).toEqual([401, 401, 401, 401, 401, 401])
      expect(statuses[6]).toBe(429)
    })
  })
})