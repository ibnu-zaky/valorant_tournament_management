import { z } from 'zod'

export const soloRegisterSchema = z.object({
  riot_id: z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/),
  duo_partner_riot_id: z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/).optional(),
})

export type SoloRegisterDto = z.infer<typeof soloRegisterSchema>