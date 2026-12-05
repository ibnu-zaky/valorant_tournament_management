import { prisma } from '../../lib/prisma'

export async function logAction(
  userId: string,
  action: string,
  entityType: string,
  entityId: string,
  metadata?: Record<string, unknown>
) {
  return prisma.activity_log.create({
    data: {
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata_json: metadata ? (metadata as any) : null,
    },
  })
}

export async function listActivity(params: {
  page?: number
  limit?: number
  userId?: string
  action?: string
  entityType?: string
}) {
  const page = params.page ?? 1
  const limit = params.limit ?? 20
  const skip = (page - 1) * limit

  const where: any = {}
  if (params.userId) where.user_id = params.userId
  if (params.action) where.action = params.action
  if (params.entityType) where.entity_type = params.entityType

  const [items, total] = await Promise.all([
    prisma.activity_log.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
    }),
    prisma.activity_log.count({ where }),
  ])

  return { items, total, page, limit }
}