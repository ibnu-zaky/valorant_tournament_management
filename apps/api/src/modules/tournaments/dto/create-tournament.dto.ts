import { z } from 'zod'
import { TournamentFormat, RegistrationMode } from '@prisma/client'

export const createTournamentSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().max(1000).optional(),
  format: z.nativeEnum(TournamentFormat),
  registration_mode: z.nativeEnum(RegistrationMode),
  rules_json: z.record(z.any()).optional(),
})

export type CreateTournamentDto = z.infer<typeof createTournamentSchema>