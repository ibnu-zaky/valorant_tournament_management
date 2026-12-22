import { updateProfileSchema } from './dto/update-profile.dto'
import { updateRankSchema } from './dto/update-rank.dto'
import { prisma } from '../../lib/prisma'
import { HttpError } from '../auth/auth.service'
import { rankWeightFor } from '../../lib/rank'
import { CurrentRank } from '@prisma/client'
import { PUBLIC_USER_SELECT, toPublicUser } from '../../lib/user'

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

export async function updateMe(
  userId: string,
  body: { username?: string; email?: string },
) {
  const validated = updateProfileSchema.parse(body)

  const existingByEmail = await prisma.users.findUnique({
    where: { email: validated.email! },
  })
  if (existingByEmail && existingByEmail.id !== userId) {
    throw new HttpError(409, 'Email already registered')
  }

  const existingByUsername = await prisma.users.findUnique({
    where: { username: validated.username! },
  })
  if (existingByUsername && existingByUsername.id !== userId) {
    throw new HttpError(409, 'Username already taken')
  }

  const user = await prisma.users.update({
    where: { id: userId },
    data: {
      username: validated.username,
      email: validated.email,
      riot_id: undefined,
    },
  })
  return toPublicUser(user)
}

export async function updateRank(userId: string, body: { current_rank: CurrentRank }) {
  const validated = updateRankSchema.parse(body)
  const user = await prisma.users.update({
    where: { id: userId },
    data: {
      current_rank: validated.current_rank,
      rank_weight: rankWeightFor(validated.current_rank),
    },
  })
  return toPublicUser(user)
}

export async function searchUsersByRiotId(query: string) {
  const users = await prisma.users.findMany({
    where: { riot_id: { startsWith: query } },
    select: PUBLIC_USER_SELECT,
    take: 10,
  })
  return users.map((u) => toPublicUser(u))
}