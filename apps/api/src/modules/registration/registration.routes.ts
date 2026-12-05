import { Router } from 'express'
import { partyRegisterSchema } from './dto/party-register.dto'
import { soloRegisterSchema } from './dto/solo-register.dto'
import { registerParty, registerSolo, getRegistrationStatus } from './registration.service'
import { authMiddleware, AuthRequest } from '../../middleware/auth.middleware'

const router = Router()

router.post('/:id/register/party', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const dto = partyRegisterSchema.parse(req.body)
    const team = await registerParty(req.params.id, req.body, req.user!.userId)
    res.status(201).json({ success: true, data: team })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 403 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/:id/register/solo', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const dto = soloRegisterSchema.parse(req.body)
    const result = await registerSolo(req.params.id, req.body, req.user!.userId)
    res.status(201).json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 404) {
      res.status(err.status).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.get('/:id/registration-status', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const status = await getRegistrationStatus(req.params.id, req.user!.userId)
    res.status(200).json({ success: true, data: status })
  } catch (err: any) {
    if (err?.status === 404) {
      res.status(404).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

export const registrationRoutes = router