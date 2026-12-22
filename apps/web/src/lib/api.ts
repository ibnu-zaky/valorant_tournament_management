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
    accessToken: string
    refreshToken: string
  }
  message?: string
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
}