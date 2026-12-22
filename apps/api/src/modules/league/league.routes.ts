import { Router } from 'express'
import { generateLeague, calculateStandings } from './league.service'
import { authMiddleware, roleMiddleware, AuthRequest } from '../../middleware/auth.middleware'
import { logAction } from '../../modules/activity/activity.service'
import { prisma } from '../../lib/prisma'

const router = Router()

router.post('/tournaments/:id/generate-league', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const double = req.body.double === true
    const result = await generateLeague(req.params.id, double)
    await logAction(req.user!.userId, 'GENERATE_LEAGUE', 'Tournament', req.params.id, { matches: result.matches })
    res.status(201).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.get('/tournaments/:id/standings', async (req, res, next) => {
  try {
    const standings = await calculateStandings(req.params.id)
    res.json({ success: true, data: standings })
  } catch (err: any) {
    next(err)
  }
})

router.get('/tournaments/:id/matches', async (req, res, next) => {
  try {
    const matches = await prisma.matches.findMany({
      where: { tournament_id: req.params.id },
      include: { team_a: true, team_b: true, winner: true },
      orderBy: [{ round_number: 'asc' }, { match_order: 'asc' }],
    })
    res.json({ success: true, data: matches })
  } catch (err: any) {
    next(err)
  }
})

export const leagueRoutes = router