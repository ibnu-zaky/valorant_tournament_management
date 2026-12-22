import { io, type Socket } from 'socket.io-client'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

let accessTokenCache: string | null = null

export function setSocketAccessToken(token: string | null) {
  accessTokenCache = token
}

async function refreshToken(): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
    if (!res.ok) return null
    const data = (await res.json()) as { data?: { accessToken?: string } }
    const token = data.data?.accessToken ?? null
    if (token) accessTokenCache = token
    return token
  } catch {
    return null
  }
}

export function createVetoSocket(matchId: string, token?: string): Socket {
  if (token) accessTokenCache = token
  const socket = io(`${API_BASE}/veto/${matchId}`, {
    transports: ['websocket', 'polling'],
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 500,
    auth: (cb) => cb({ token: accessTokenCache }),
  })

  socket.on('connect_error', async (err) => {
    if (err.message.includes('Unauthorized')) {
      const fresh = await refreshToken()
      if (fresh) {
        socket.auth = { token: fresh }
        socket.connect()
      }
    }
  })

  return socket
}
