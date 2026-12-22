import { Router } from 'express'
import { getBracket } from './bracket.service'

const router = Router()

router.get('/tournaments/:id', async (req, res, next) => {
  try {
    const data = await getBracket(req.params.id)
    res.json({ success: true, data })
  } catch (err: any) {
    if (err?.status === 404) {
      res.status(404).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

export const bracketRoutes = router
