import { z } from 'zod'
import { CurrentRank } from '@prisma/client'

export const updateRankSchema = z.object({
  current_rank: z.nativeEnum(CurrentRank),
})

export type UpdateRankDto = z.infer<typeof updateRankSchema>