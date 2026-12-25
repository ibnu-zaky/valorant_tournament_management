import domain from '@valorant-tournament/shared'

export type PublicUser = {
  id: string
  username: string
  riot_id: string
  current_rank: string
  rank_weight: number
}

export type User = {
  id: string
  username: string
  email: string
  riot_id: string
  current_rank: string
  rank_weight: number
  role: string
}

export type AuthResponse = {
  success: boolean
  data?: {
    user: User
  }
  message?: string
}

export const TOURNAMENT_FORMATS = ['KNOCKOUT_SINGLE', 'KNOCKOUT_DOUBLE', 'LEAGUE', 'VCT_HYBRID'] as const
export const REGISTRATION_MODES = ['PARTY_ONLY', 'SOLO_DUO_BALANCED', 'HYBRID'] as const
export const TOURNAMENT_STATUSES = domain.TOURNAMENT_STATUSES

export type TournamentFormat = (typeof TOURNAMENT_FORMATS)[number]
export type RegistrationMode = (typeof REGISTRATION_MODES)[number]
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number]
export type MatchStatus = (typeof domain.MATCH_STATUSES)[number]

export type Tournament = {
  id: string
  title: string
  description: string | null
  format: TournamentFormat
  registration_mode: RegistrationMode
  rules_json: Record<string, unknown> | null
  status: TournamentStatus
  created_at: string
  updated_at: string
}

export type TournamentInput = {
  title: string
  description?: string
  format: TournamentFormat
  registration_mode: RegistrationMode
  rules_json?: Record<string, unknown>
}

export type BalancedRegistrant = {
  userId: string
  riotId: string
}

export type BalancedTeam = {
  id: string
  name: string
  captainId: string
  members: Array<{ userId: string; riotId: string }>
  avgRankWeight: number
}

export type BalanceResult = {
  teams: BalancedTeam[]
}

export type TeamSummary = {
  id: string
  name: string
  captain_id?: string
  avg_rank_weight?: number
}

export type VetoMethod = 'RPS' | 'BAN_PICK' | 'RANDOMIZER'

export type Match = {
  id: string
  tournament_id: string
  round_number: number
  match_order: number
  team_a_id: string | null
  team_b_id: string | null
  team_a_score: number | null
  team_b_score: number | null
  winner_id: string | null
  selected_maps: unknown
  veto_log: unknown
  best_of: number
  veto_method?: VetoMethod | null
  status: MatchStatus
  created_at: string
  updated_at: string
  team_a?: TeamSummary | null
  team_b?: TeamSummary | null
  winner?: TeamSummary | null
  map_results?: MapResult[]
}

export type MapResult = {
  id: string
  match_id: string
  map_name: string
  team_a_score: number
  team_b_score: number
  created_at: string
}

export type MatchMember = {
  user: { id: string; username: string; riot_id: string; current_rank: string; rank_weight: number }
}

export type MatchTeamDetail = TeamSummary & {
  members?: MatchMember[]
}

export type MatchDetail = Match & {
  team_a?: MatchTeamDetail | null
  team_b?: MatchTeamDetail | null
}

export type BracketData = {
  tournament: Tournament & { teams?: TeamSummary[] }
  matches: Match[]
}

export type Standing = {
  id: string
  name: string
  tournament_id: string
  points: number
  wins: number
  draws: number
  losses: number
  rounds_won: number
  rounds_lost: number
  round_differential: number
}

export type ActivityLog = {
  id: string
  user_id: string
  action: string
  entity_type: string
  entity_id: string
  metadata_json: Record<string, unknown> | null
  created_at: string
}

export type ActivityList = {
  items: ActivityLog[]
  total: number
  page: number
  limit: number
}

export type OcrPlayerStat = {
  ign?: string | null
  matched_ign?: string | null
  user_id?: string | number | null
  confidence?: number
  overall_confidence?: number
  acs?: number | null
  kills?: number | null
  deaths?: number | null
  assists?: number | null
  first_bloods?: number | null
  kda?: number
  warnings?: string[]
}

export type OcrParseResult = {
  match_id?: string
  expected_igns?: string[]
  team_a_score: number
  team_b_score: number
  players: OcrPlayerStat[]
  overall_confidence: number
  warnings: string[]
}

export type OcrCommitPlayer = {
  user_id: string
  team_id: string
  agent_played: string
  acs: number
  kills: number
  deaths: number
  assists: number
  first_bloods: number
}

export type LeaderboardEntry = {
  user_id: string
  username: string
  riot_id: string
  team_id: string
  team_name: string
  maps_played: number
  total_acs: number
  avg_acs: number
  total_kills: number
  total_deaths: number
  total_assists: number
  total_first_bloods: number
  avg_kda: number
  max_mvp_score: number
  avg_mvp_score: number
}

export type LeaderboardResponse = {
  top_fraggers: LeaderboardEntry[]
  highest_kda: LeaderboardEntry[]
  most_first_bloods: LeaderboardEntry[]
  tournament_mvp: LeaderboardEntry | null
  all: LeaderboardEntry[]
}

export type PlayerProfile = {
  id: string
  username: string
  riot_id: string
  current_rank: string
  rank_weight: number
}

export type PlayerTotals = {
  maps_played: number
  wins: number
  losses: number
  win_rate: number
  total_kills: number
  total_deaths: number
  total_assists: number
  total_first_bloods: number
  avg_acs: number
  avg_kda: number
  avg_mvp_score: number
}

export type AgentBreakdown = {
  agent: string
  maps_played: number
  wins: number
  losses: number
  win_rate: number
  avg_acs: number
  avg_kda: number
  total_kills: number
  total_deaths: number
  total_assists: number
}

export type PlayerStatsResponse = {
  player: PlayerProfile
  totals: PlayerTotals
  per_agent: AgentBreakdown[]
}

export type PlayerMatchHistoryItem = {
  match_id: string
  date: string
  tournament_id: string
  tournament_title: string
  team_id: string
  team_name: string
  agent: string
  acs: number
  kills: number
  deaths: number
  assists: number
  result: 'WIN' | 'LOSS' | 'UNKNOWN'
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

async function tryRefresh(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
    })
    return res.ok
  } catch {
    return false
  }
}

async function fetchApi<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include',
  })
  if (res.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/register') && !path.startsWith('/auth/refresh')) {
    const refreshed = await tryRefresh()
    if (refreshed) return fetchApi<T>(path, options, false)
  }
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data.message || 'Request failed')
  }
  return data as T
}

export const api = {
  register: (data: { username: string; email: string; password: string; riot_id: string; current_rank: string }) =>
    fetchApi<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    fetchApi<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  me: () => fetchApi<{ success: boolean; data: User }>('/auth/me'),

  logout: () => fetchApi<{ success: boolean }>('/auth/logout', { method: 'POST' }),

  tournaments: {
    list: (status?: TournamentStatus) =>
      fetchApi<{ success: boolean; data: Tournament[] }>(`/tournaments${status ? `?status=${status}` : ''}`),
    get: (id: string) =>
      fetchApi<{ success: boolean; data: Tournament }>(`/tournaments/${id}`),
    create: (data: TournamentInput) =>
      fetchApi<{ success: boolean; data: Tournament }>('/tournaments', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<TournamentInput>) =>
      fetchApi<{ success: boolean; data: Tournament }>(`/tournaments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    updateStatus: (id: string, status: TournamentStatus) =>
      fetchApi<{ success: boolean; data: Tournament }>(`/tournaments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    registerParty: (tournamentId: string, body: { member_riot_ids: string[]; sub_riot_ids: string[] }) =>
      fetchApi(`/registration/${tournamentId}/register/party`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    registerSolo: (tournamentId: string, body: { riot_id: string; duo_partner_riot_id?: string }) =>
      fetchApi(`/registration/${tournamentId}/register/solo`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    balance: (tournamentId: string, registrants: BalancedRegistrant[]) =>
      fetchApi<{ success: boolean; data: BalanceResult }>(`/tournaments/${tournamentId}/balance`, {
        method: 'POST',
        body: JSON.stringify({ registrants }),
      }),
  },

  bracket: {
    get: (tournamentId: string) =>
      fetchApi<{ success: boolean; data: BracketData }>(`/bracket/tournaments/${tournamentId}`),
    generate: (tournamentId: string) =>
      fetchApi<{ success: boolean; data: { matches: number; rounds: number } }>(
        `/tournaments/${tournamentId}/generate-bracket`,
        { method: 'POST' },
      ),
  },

  league: {
    standings: (tournamentId: string) =>
      fetchApi<{ success: boolean; data: Standing[] }>(`/league/tournaments/${tournamentId}/standings`),
    matches: (tournamentId: string) =>
      fetchApi<{ success: boolean; data: Match[] }>(`/league/tournaments/${tournamentId}/matches`),
    generate: (tournamentId: string, double = false) =>
      fetchApi<{ success: boolean; data: { rounds: number; matches: number } }>(
        `/league/tournaments/${tournamentId}/generate-league`,
        { method: 'POST', body: JSON.stringify({ double }) },
      ),
  },

  vct: {
    generate: (tournamentId: string) =>
      fetchApi<{ success: boolean; data: { totalMatches: number; totalGroups: number } }>(
        `/tournaments/${tournamentId}/generate-vct`,
        { method: 'POST' },
      ),
  },

  leaderboard: {
    get: (tournamentId: string) =>
      fetchApi<{ success: boolean; data: LeaderboardResponse }>(`/tournaments/${tournamentId}/leaderboard`),
  },

  players: {
    getStats: (id: string) =>
      fetchApi<{ success: boolean; data: PlayerStatsResponse }>(`/players/${id}/stats`),
    getMatches: (id: string) =>
      fetchApi<{ success: boolean; data: PlayerMatchHistoryItem[] }>(`/players/${id}/matches`),
  },

  matches: {
    get: (matchId: string) =>
      fetchApi<{ success: boolean; data: MatchDetail }>(`/matches/${matchId}`),
    submitScore: (matchId: string, body: { team_a_score: number; team_b_score: number }) =>
      fetchApi<{ success: boolean; data: Match }>(`/matches/${matchId}/score`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    updateStatus: (matchId: string, status: Match['status']) =>
      fetchApi<{ success: boolean; data: Match }>(`/matches/${matchId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    ocrParse: (matchId: string, imageBase64: string) =>
      fetchApi<{ success: boolean; data: OcrParseResult }>(`/matches/${matchId}/ocr/parse`, {
        method: 'POST',
        body: JSON.stringify({ imageBase64 }),
      }),
    ocrCommit: (
      matchId: string,
      body: { map_name: string; team_a_score: number; team_b_score: number; players: OcrCommitPlayer[] },
    ) =>
      fetchApi<{
        success: boolean
        data: {
          stats_count: number
          match_completed: boolean
          team_a_score: number
          team_b_score: number
        }
      }>(`/matches/${matchId}/ocr/commit`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  users: {
    search: (riot_id: string) =>
      fetchApi<{ success: boolean; data: PublicUser[] }>(`/users/search?riot_id=${encodeURIComponent(riot_id)}`),
  },

  activity: {
    list: (params?: { page?: number; limit?: number; userId?: string; action?: string; entityType?: string; dateFrom?: string; dateTo?: string }) => {
      const q = new URLSearchParams()
      if (params?.page) q.set('page', String(params.page))
      if (params?.limit) q.set('limit', String(params.limit))
      if (params?.userId) q.set('userId', params.userId)
      if (params?.action) q.set('action', params.action)
      if (params?.entityType) q.set('entityType', params.entityType)
      if (params?.dateFrom) q.set('dateFrom', params.dateFrom)
      if (params?.dateTo) q.set('dateTo', params.dateTo)
      const suffix = q.toString() ? `?${q.toString()}` : ''
      return fetchApi<{ success: boolean; data: ActivityList }>(`/activity${suffix}`)
    },
  },
}