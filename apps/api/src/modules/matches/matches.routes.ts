import { Router } from 'express'
import { getMatch, updateMatchScore, updateMatchStatus, createMatch, ScoreEntry } from './matches.service'
import { authMiddleware, roleMiddleware, AuthRequest } from '../../middleware/auth.middleware'
import { matchScoreSchema, matchStatusSchema } from './dto/match-status.dto'
import { logAction } from '../activity/activity.service'
import { parseMatchOcr, commitMatchOcr } from './ocr.service'

const router = Router()

router.get('/', async (_req, res) => {
  res.json({ success: true, data: null })
})

router.get('/:id', async (req, res, next) => {
  try {
    const match = await getMatch(req.params.id)
    if (!match) {
      res.status(404).json({ success: false, message: 'Match not found' })
      return
    }
    res.json({ success: true, data: match })
  } catch (err: any) {
    if (err?.status === 404) {
      res.status(404).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

async function handleScore(req: AuthRequest, res: any, next: any) {
  try {
    const body: ScoreEntry = matchScoreSchema.parse(req.body)
    const result = await updateMatchScore(req.params.id, body)
    await logAction(req.user!.userId, 'UPDATE_MATCH_SCORE', 'Match', req.params.id, {
      team_a_score: body.team_a_score,
      team_b_score: body.team_b_score,
      winner_id: (result as any).winner_id,
    })
    res.status(200).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
}

async function handleStatus(req: AuthRequest, res: any, next: any) {
  try {
    const { status } = matchStatusSchema.parse(req.body)
    const result = await updateMatchStatus(req.params.id, status)
    await logAction(req.user!.userId, 'UPDATE_MATCH_STATUS', 'Match', req.params.id, { status })
    res.status(200).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
}

router.post('/:id/score', authMiddleware, roleMiddleware(['ADMIN']), handleScore)
router.patch('/:id/score', authMiddleware, roleMiddleware(['ADMIN']), handleScore)
router.post('/:id/status', authMiddleware, roleMiddleware(['ADMIN']), handleStatus)
router.patch('/:id/status', authMiddleware, roleMiddleware(['ADMIN']), handleStatus)

router.post('/:id', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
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

router.post('/:id/ocr/parse', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const imageBase64 = (req.body?.imageBase64 || req.body?.image_base64 || '') as string
    const result = await parseMatchOcr(req.params.id, imageBase64)
    res.status(200).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/:id/ocr/commit', authMiddleware, roleMiddleware(['ADMIN']), async (req: AuthRequest, res, next) => {
  try {
    const result = await commitMatchOcr(req.params.id, req.body)
    await logAction(req.user!.userId, 'OCR_COMMIT', 'Match', req.params.id, {
      map_name: req.body?.map_name,
      team_a_score: req.body?.team_a_score,
      team_b_score: req.body?.team_b_score,
      stats_count: result.stats_count,
    })
    res.status(200).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

export const matchesRoutes = router
