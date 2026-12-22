export const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  riot_id: true,
  current_rank: true,
  rank_weight: true,
  role: true,
  created_at: true,
  updated_at: true,
} as const

export type PublicUser = {
  id: string
  username: string
  riot_id: string
  current_rank: string
  rank_weight: number
  role: string
  created_at: Date
  updated_at: Date
}

export function toPublicUser<T extends Record<string, any>>(user: T | null | undefined): Omit<T, 'password_hash' | 'email'> | null {
  if (!user) return null
  const { password_hash: _pw, email: _em, ...rest } = user as any
  return rest
}
