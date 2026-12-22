import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    activity_log: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

const adminToken = signAccessToken({ userId: 'admin-id', role: 'ADMIN' })
const adminAuth = [`access_token=${adminToken}`]

const baseActivity = {
  id: 'act-1',
  user_id: 'admin-id',
  action: 'CREATE_TOURNAMENT',
  entity_type: 'Tournament',
  entity_id: 'tour-1',
  metadata_json: null,
  created_at: new Date(),
}

beforeEach(() => jest.clearAllMocks())
afterAll(async () => { await (prisma as any).$disconnect() })

describe('Activity log', () => {
  it('creates a log entry via POST /:entityType/:entityId/log', async () => {
    (prisma.activity_log.create as jest.Mock).mockResolvedValue(baseActivity as any)

    const res = await request(app)
      .post('/activity/Tournament/tour-1/log')
      .set('Cookie', adminAuth)
      .send({ action: 'CREATE_TOURNAMENT', metadata: { title: 'Test' } })
      .expect(201)

    expect(res.body.success).toBe(true)
    expect(prisma.activity_log.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          user_id: 'admin-id',
          action: 'CREATE_TOURNAMENT',
          entity_type: 'Tournament',
          entity_id: 'tour-1',
        }),
      })
    )
  })

  it('lists activity with user filter', async () => {
    const mockItems = [baseActivity]
    const mockTotal = 1
    ;(prisma.activity_log.findMany as jest.Mock).mockResolvedValue(mockItems as any)
    ;(prisma.activity_log.count as jest.Mock).mockResolvedValue(mockTotal)

    const res = await request(app)
      .get('/activity')
      .set('Cookie', adminAuth)
      .query({ userId: 'admin-id' })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(res.body.data.total).toBe(mockTotal)
    expect(prisma.activity_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { user_id: 'admin-id' } })
    )
  })

  it('lists activity with action filter', async () => {
    const mockItems = [baseActivity]
    const mockTotal = 1
    ;(prisma.activity_log.findMany as jest.Mock).mockResolvedValue(mockItems as any)
    ;(prisma.activity_log.count as jest.Mock).mockResolvedValue(mockTotal)

    const res = await request(app)
      .get('/activity')
      .set('Cookie', adminAuth)
      .query({ action: 'CREATE_TOURNAMENT' })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(prisma.activity_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { action: 'CREATE_TOURNAMENT' } })
    )
  })

  it('lists activity with entityType filter', async () => {
    const mockItems = [baseActivity]
    const mockTotal = 1
    ;(prisma.activity_log.findMany as jest.Mock).mockResolvedValue(mockItems as any)
    ;(prisma.activity_log.count as jest.Mock).mockResolvedValue(mockTotal)

    const res = await request(app)
      .get('/activity')
      .set('Cookie', adminAuth)
      .query({ entityType: 'Tournament' })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(prisma.activity_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { entity_type: 'Tournament' } })
    )
  })

  it('lists activity with date filter', async () => {
    const mockItems = [baseActivity]
    const mockTotal = 1
    ;(prisma.activity_log.findMany as jest.Mock).mockResolvedValue(mockItems as any)
    ;(prisma.activity_log.count as jest.Mock).mockResolvedValue(mockTotal)

    const res = await request(app)
      .get('/activity')
      .set('Cookie', adminAuth)
      .query({ dateFrom: '2024-01-01', dateTo: '2024-12-31' })
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(prisma.activity_log.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { created_at: expect.any(Object) } })
    )
  })

  it('rejects non-admin', async () => {
    const playerToken = signAccessToken({ userId: 'player', role: 'PLAYER' })
    await request(app)
      .post('/activity/Tournament/tour-1/log')
      .set('Cookie', [`access_token=${playerToken}`])
      .send({ action: 'CREATE_TOURNAMENT' })
      .expect(403)
  })
})
