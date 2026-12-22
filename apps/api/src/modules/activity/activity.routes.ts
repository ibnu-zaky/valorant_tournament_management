import { Router } from 'express'
import { logAction, listActivity } from './activity.service'
import { authMiddleware, roleMiddleware } from '../../middleware/auth.middleware'
import { AuthRequest } from '../../middleware/auth.middleware'

const router = Router()

router.post('/:entityType/:entityId/log', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const { entityType, entityId } = req.params
    const { action, metadata } = req.body
    const log = await logAction(req.user!.userId, action ?? 'unknown', entityType, entityId, metadata)
    res.status(201).json({ success: true, data: log })
  } catch (err: any) {
    next(err)
  }
})

router.get('/', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const { page = 1, limit = 50, userId, action, entityType, dateFrom, dateTo } = req.query
    const result = await listActivity({
      page: Number(page),
      limit: Number(limit),
      userId: userId as string,
      action: action as string,
      entityType: entityType as string,
      dateFrom: dateFrom ? new Date(dateFrom as string) : undefined,
      dateTo: dateTo ? new Date(dateTo as string) : undefined,
    })
    res.status(200).json({ success: true, data: result })
  } catch (err: any) {
    next(err)
  }
})

export const activityRoutes = router