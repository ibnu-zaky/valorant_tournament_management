import { Request, Response, NextFunction } from 'express'
import { verifyAccessToken } from '../lib/jwt'

export interface AuthRequest extends Request {
  user?: {
    userId: string
    role: string
  }
}

export function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const token = req.cookies.access_token

  if (!token) {
    res.status(401).json({ success: false, message: 'No access token' })
    return
  }

  const decoded = verifyAccessToken(token)
  if (!decoded) {
    res.status(401).json({ success: false, message: 'Invalid or expired token' })
    return
  }

  req.user = decoded
  next()
}

export function roleMiddleware(allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Not authenticated' })
      return
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: 'Forbidden' })
      return
    }
    next()
  }
}