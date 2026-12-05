import { z } from 'zod'

export const updateProfileSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/).optional(),
  email: z.string().email().optional(),
})

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>