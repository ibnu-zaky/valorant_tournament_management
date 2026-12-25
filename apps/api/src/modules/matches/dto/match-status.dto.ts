import domain from '@valorant-tournament/shared'
import { z } from 'zod'

export const matchStatusSchema = z.object({
  status: z.enum(domain.MATCH_STATUSES),
})

export const matchScoreSchema = z.object({
  team_a_score: z.number().int(),
  team_b_score: z.number().int(),
})
