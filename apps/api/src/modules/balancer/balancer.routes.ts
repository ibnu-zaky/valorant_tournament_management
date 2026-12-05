import { Router } from 'express'
import { balanceSchema } from './dto/balance.dto'
import { balanceTournament, rankWeightFor, Registrant } from './balancer.service'
import { authMiddleware, roleMiddleware, AuthRequest } from '../../middleware/auth.middleware'

const router = Router()

router.post('/tournaments/:id/balance', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const dto = balanceSchema.parse(req.body)
    const registrants: Registrant[] = dto.registrants.map(r => ({
      userId: r.userId,
      riotId: r.riotId,
      rankWeight: rankWeightFor(r.rank),
    }))
    const result = await balanceTournament(req.params.id, registrants)
    res.status(201).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

export const balancerRoutes = router