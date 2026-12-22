import { Router, Request } from 'express'
import { registerSchema } from './dto'
import { authController } from './auth.controller'
import { register, login, getMe } from './auth.service'
import { authMiddleware, AuthRequest } from '../../middleware/auth.middleware'
import { signAccessToken, verifyRefreshToken } from '../../lib/jwt'

const router = Router()

const ctrl = authController(register, login, getMe)

router.post('/register', async (req: Request, res, next) => {
  try {
    const dto = registerSchema.parse(req.body)
    const result = await register(dto)
    res
      .cookie('access_token', result.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000,
      })
      .cookie('refresh_token', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      })
      .status(201)
      .json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 409) {
      res.status(409).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.post('/login', async (req: Request, res, next) => {
  try {
    const result = await login(req.body)
    res
      .cookie('access_token', result.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000,
      })
      .cookie('refresh_token', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      })
      .status(200)
      .json({ success: true, data: result })
  } catch (err: any) {
    if (err?.status === 401) {
      res.status(401).json({ success: false, message: err.message })
      return
    }
    next(err)
  }
})

router.get('/me', authMiddleware, async (req: AuthRequest, res, next) => {
  try {
    const user = await getMe(req.user!.userId)
    res.status(200).json({ success: true, data: user })
  } catch (err: any) {
    next(err)
  }
})

router.post('/logout', authMiddleware, (_req: AuthRequest, res) => {
  res
    .clearCookie('access_token')
    .clearCookie('refresh_token')
    .json({ success: true, message: 'Logged out' })
})

router.post('/refresh', (req: Request, res) => {
  const token = req.cookies?.refresh_token
  if (!token) {
    res.status(401).json({ success: false, message: 'No refresh token' })
    return
  }
  const decoded = verifyRefreshToken(token)
  if (!decoded) {
    res.status(401).json({ success: false, message: 'Invalid or expired refresh token' })
    return
  }
  const accessToken = signAccessToken({ userId: decoded.userId, role: decoded.role })
  res
    .cookie('access_token', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
    })
    .status(200)
    .json({ success: true, data: { accessToken } })
})

export const authRoutes = router