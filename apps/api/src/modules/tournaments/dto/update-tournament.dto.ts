import { z } from 'zod'
import { TournamentFormat, RegistrationMode } from '@prisma/client'

export const updateTournamentSchema = z.object({
  title: z.string().min(3).max(120).optional(),
  description: z.string().max(1000).optional(),
  format: z.nativeEnum(TournamentFormat).optional(),
  registration_mode: z.nativeEnum(RegistrationMode).optional(),
  rules_json: z.record(z.any()).optional(),
})

export type UpdateTournamentDto = z.infer<typeof updateTournamentSchema>