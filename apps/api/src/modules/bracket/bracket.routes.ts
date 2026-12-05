import { Router } from 'express'
import { getTournament } from './bracket.service'
import { authMiddleware } from '../../middleware/auth.middleware'

const router = Router()

router.get('/matches/:id', async (_req, res) => {
  res.json({ success: true, data: null })
})

export const bracketRoutes = router