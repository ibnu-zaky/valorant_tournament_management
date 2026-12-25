import { z } from 'zod'

export const balanceSchema = z.object({
  registrants: z.array(z.object({
    userId: z.string().uuid(),
    riotId: z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/),
  })).min(5).max(50),
})

export type BalanceDto = z.infer<typeof balanceSchema>