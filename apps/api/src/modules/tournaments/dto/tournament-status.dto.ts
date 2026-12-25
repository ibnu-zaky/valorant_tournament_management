import domain from '@valorant-tournament/shared'
import { z } from 'zod'

export const tournamentStatusSchema = z.object({
  status: z.enum(domain.TOURNAMENT_STATUSES),
})
