import { z } from 'zod'

export const partyRegisterSchema = z.object({
  captain_id: z.string().uuid(),
  member_riot_ids: z.array(z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/)).min(5).max(5),
  sub_riot_ids: z.array(z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/)).min(0).max(2),
})

export type PartyRegisterDto = z.infer<typeof partyRegisterSchema>