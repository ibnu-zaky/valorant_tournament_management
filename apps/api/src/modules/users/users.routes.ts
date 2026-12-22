import { Router } from 'express'
import { updateProfileSchema } from './dto/update-profile.dto'
import { updateRankSchema } from './dto/update-rank.dto'
import { getMe, updateMe, updateRank, searchUsersByRiotId } from './users.service'
import { authMiddleware, AuthRequest } from '../../middleware/auth.middleware'

const router = Router()

router.get('/me', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const user = await getMe(req.user!.userId)
    res.status(200).json({ success: true, data: user })
  } catch (err: any) {
    if (err?.status === 404) {
      res.status(404).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.patch('/me', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const dto = updateProfileSchema.parse(req.body)
    const user = await updateMe(req.user!.userId, dto)
    res.status(200).json({ success: true, data: user })
  } catch (err: any) {
    if (err?.status === 409) {
      res.status(409).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.patch('/me/rank', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const dto = updateRankSchema.parse(req.body)
    const user = await updateRank(req.user!.userId, dto)
    res.status(200).json({ success: true, data: user })
  } catch (err: any) {
    next(err)
  }
})

router.get('/search', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const q = (req.query.riot_id as string) || ''
    const users = await searchUsersByRiotId(q)
    res.status(200).json({ success: true, data: users })
  } catch (err: any) {
    next(err)
  }
})

export const usersRoutes = router