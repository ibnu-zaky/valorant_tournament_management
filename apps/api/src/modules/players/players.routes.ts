import { Router } from 'express'
import { getPlayerMatches, getPlayerStats } from './players.service'

const router = Router()

router.get('/:id/stats', async (req, res, next) => {
  try {
    const data = await getPlayerStats(req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err: any) {
    if (err?.status) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.get('/:id/matches', async (req, res, next) => {
  try {
    const data = await getPlayerMatches(req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err: any) {
    if (err?.status) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

export const playersRoutes = router
