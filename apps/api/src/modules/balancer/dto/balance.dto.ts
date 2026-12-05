import { z } from 'zod'

export const balanceSchema = z.object({
  registrants: z.array(z.object({
    userId: z.string().uuid(),
    riotId: z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/),
    rank: z.enum([
      'IRON_1', 'IRON_2', 'IRON_3',
      'BRONZE_1', 'BRONZE_2', 'BRONZE_3',
      'SILVER_1', 'SILVER_2', 'SILVER_3',
      'GOLD_1', 'GOLD_2', 'GOLD_3',
      'PLATINUM_1', 'PLATINUM_2', 'PLATINUM_3',
      'DIAMOND_1', 'DIAMOND_2', 'DIAMOND_3',
      'ASCENDANT_1', 'ASCENDANT_2', 'ASCENDANT_3',
      'IMMORTAL_1', 'IMMORTAL_2', 'IMMORTAL_3',
      'RADIANT',
    ]),
  })).min(5).max(50),
})

export type BalanceDto = z.infer<typeof balanceSchema>