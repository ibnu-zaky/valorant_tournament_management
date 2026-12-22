import { z } from 'zod'
import { registerSchema, loginSchema } from './dto'
import { prisma } from '../../lib/prisma'
import { CurrentRank } from '@prisma/client'
import { hashPassword, comparePasswords } from '../../lib/bcrypt'
import { signAccessToken, signRefreshToken } from '../../lib/jwt'
import { rankWeightFor } from '../../lib/rank'
import { PUBLIC_USER_SELECT, toPublicUser } from '../../lib/user'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function register(dto: z.infer<typeof registerSchema>) {
  const validated = registerSchema.parse(dto)

  const existingByEmail = await prisma.users.findUnique({
    where: { email: validated.email },
  })
  if (existingByEmail) {
    throw new HttpError(409, 'Email already registered')
  }

  const existingByRiotId = await prisma.users.findUnique({
    where: { riot_id: validated.riot_id },
  })
  if (existingByRiotId) {
    throw new HttpError(409, 'Riot ID already registered')
  }

  const hashed = await hashPassword(validated.password)

  const user = await prisma.users.create({
    data: {
      username: validated.username,
      email: validated.email,
      password_hash: hashed,
      riot_id: validated.riot_id,
      current_rank: validated.current_rank,
      rank_weight: rankWeightFor(validated.current_rank),
      role: 'PLAYER',
    },
  })

  const accessToken = signAccessToken({ userId: user.id, role: user.role })
  const refreshToken = signRefreshToken({ userId: user.id, role: user.role })

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      riot_id: user.riot_id,
      current_rank: user.current_rank,
      rank_weight: user.rank_weight,
      role: user.role,
    },
    accessToken,
    refreshToken,
  }
}

export async function login(dto: z.infer<typeof loginSchema>) {
  const validated = loginSchema.parse(dto)

  const user = await prisma.users.findUnique({
    where: { email: validated.email },
  })
  if (!user) {
    throw new HttpError(401, 'Invalid credentials')
  }

  const valid = await comparePasswords(validated.password, user.password_hash)
  if (!valid) {
    throw new HttpError(401, 'Invalid credentials')
  }

  const accessToken = signAccessToken({ userId: user.id, role: user.role })
  const refreshToken = signRefreshToken({ userId: user.id, role: user.role })

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      riot_id: user.riot_id,
      current_rank: user.current_rank,
      rank_weight: user.rank_weight,
      role: user.role,
    },
    accessToken,
    refreshToken,
  }
}

export async function getMe(userId: string) {
  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: PUBLIC_USER_SELECT,
  })
  if (!user) {
    throw new HttpError(404, 'User not found')
  }
  return toPublicUser(user)
}

export async function logout() {
  // Clear cookies on client side; server-side just returns success
  // The actual cookie clearing happens on the client
  return { success: true }
}