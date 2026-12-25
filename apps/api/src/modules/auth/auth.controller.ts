import { Request, Response, NextFunction } from 'express'
import { registerSchema } from './dto'
import { AuthRequest } from '../../middleware/auth.middleware'

export function authController(registerFn: any, loginFn: any, getMeFn: any) {
  return {
    async register(req: Request, res: Response, next: NextFunction) {
      try {
        const dto = registerSchema.parse(req.body)
        const result = await registerFn(dto)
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
          .json({ success: true, data: { user: result.user } })
      } catch (err: any) {
        if (err?.status === 409) {
          res.status(409).json({ success: false, message: err.message })
          return
        }
        next(err)
      }
    },

    async login(req: Request, res: Response, next: NextFunction) {
      try {
        const result = await loginFn(req.body)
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
          .json({ success: true, data: { user: result.user } })
      } catch (err: any) {
        if (err?.status === 401) {
          res.status(401).json({ success: false, message: err.message })
          return
        }
        next(err)
      }
    },

    me(req: AuthRequest, res: Response, next: NextFunction) {
      try {
        if (!req.user) {
          res.status(401).json({ success: false, message: 'Not authenticated' })
          return
        }

        const user = getMeFn(req.user)
        res.status(200).json({ success: true, data: user })
      } catch (err: any) {
        next(err)
      }
    },
  }
}