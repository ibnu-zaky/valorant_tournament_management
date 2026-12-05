import { Router } from 'express'
import { getMatch, updateMatchScore, updateMatchStatus, createMatch, ScoreEntry } from './matches.service'
import { authMiddleware, roleMiddleware } from '../../middleware/auth.middleware'
import { MatchStatus } from '@prisma/client'

const router = Router()

router.get('/', async (_req, res, next) => {
  res.json({ success: true, data: null })
})

router.get('/:id', async (req, res, next) => {
  try {
    const match = await getMatch(req.params.id)
    res.json({ success: true, data: match })
  } catch (err: any) {
    if (err?.status === 404) {
      res.status(404).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/:id/score', authMiddleware, roleMiddleware(['ADMIN']), async (req: any, res, next) => {
  try {
    const body: ScoreEntry = req.body as ScoreEntry
    const result = await updateMatchScore(req.params.id, body)
    res.status(200).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/:id/status', authMiddleware, roleMiddleware(['ADMIN']), async (req: any, res, next) => {
  try {
    const status = req.body.status as MatchStatus
    const result = await updateMatchStatus(req.params.id, status)
    res.status(200).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/:id', authMiddleware, roleMiddleware(['ADMIN']), async (req: any, res, next) => {
  try {
    const result = await createMatch(req.params.id, 1, 1, req.body.team_a_id, req.body.team_b_id)
    res.status(201).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

export const matchesRoutes = router