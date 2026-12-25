import { Router } from 'express'
import { createTournamentSchema } from './dto/create-tournament.dto'
import { updateTournamentSchema } from './dto/update-tournament.dto'
import { createTournament, listTournaments, getTournament, updateTournament, updateTournamentStatus } from './tournaments.service'
import { generateBracket } from '../bracket/bracket.service'
import { generateVCT } from '../vct/vct.service'
import { authMiddleware, roleMiddleware, AuthRequest } from '../../middleware/auth.middleware'
import { getTournamentLeaderboard } from './leaderboard.service'
import { logAction } from '../../modules/activity/activity.service'
import { tournamentStatusSchema } from './dto/tournament-status.dto'

const router = Router()

router.post('/', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body as unknown
    const tournament = await createTournament(body)
    await logAction(req.user!.userId, 'CREATE_TOURNAMENT', 'Tournament', tournament.id, { title: tournament.title })
    res.status(201).json({ success: true, data: tournament })
  } catch (err: any) {
    if (err?.status === 400) {
      res.status(400).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.get('/', async (req, res, next) => {
  try {
    const status = req.query.status as string
    const tournaments = await listTournaments(status)
    res.status(200).json({ success: true, data: tournaments })
  } catch (err: any) {
    next(err)
  }
})

router.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const data = await getTournamentLeaderboard(req.params.id)
    res.status(200).json({ success: true, data })
  } catch (err: any) {
    if (err?.status === 404) {
      res.status(404).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const tournament = await getTournament(req.params.id)
    res.status(200).json({ success: true, data: tournament })
  } catch (err: any) {
    if (err?.status === 404) {
      res.status(404).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.patch('/:id', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const body = req.body as unknown
    const tournament = await updateTournament(req.params.id, body)
    await logAction(req.user!.userId, 'UPDATE_TOURNAMENT', 'Tournament', tournament.id)
    res.status(200).json({ success: true, data: tournament })
  } catch (err: any) {
    if (err?.status === 400) {
      res.status(400).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/:id/generate-bracket', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const result = await generateBracket(req.params.id, req.user!.userId)
    res.status(201).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/:id/generate-vct', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const result = await generateVCT(req.params.id, req.user!.userId)
    res.status(201).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.patch('/:id/status', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const { status: newStatus } = tournamentStatusSchema.parse(req.body)
    const tournament = await updateTournamentStatus(req.params.id, newStatus)
    await logAction(req.user!.userId, 'UPDATE_TOURNAMENT_STATUS', 'Tournament', tournament.id, { status: newStatus })
    res.status(200).json({ success: true, data: tournament })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

export const tournamentsRoutes = router