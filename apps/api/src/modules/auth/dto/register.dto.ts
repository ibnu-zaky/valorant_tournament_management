import { z } from 'zod'
import { CurrentRank } from '@prisma/client'

export const registerSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  riot_id: z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/),
  current_rank: z.nativeEnum(CurrentRank),
})

export type RegisterDto = z.infer<typeof registerSchema>