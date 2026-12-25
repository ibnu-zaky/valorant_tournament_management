import { CurrentRank } from '@prisma/client'
import domain from '@valorant-tournament/shared'

export function rankWeightFor(rank: CurrentRank): number {
  const weights: Record<CurrentRank, number> = domain.RANK_WEIGHTS
  return weights[rank]
}