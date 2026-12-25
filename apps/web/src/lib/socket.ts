import { io, type Socket } from 'socket.io-client'

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

async function refreshAccessCookie(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
    return res.ok
  } catch {
    return false
  }
}

export function createVetoSocket(matchId: string): Socket {
  const socket = io(`${API_BASE}/veto/${matchId}`, {
    transports: ['websocket', 'polling'],
    autoConnect: false,
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 500,
    auth: (cb) => cb({}),
  })

  socket.on('connect_error', async (err) => {
    if (err.message.includes('Unauthorized')) {
      if (await refreshAccessCookie()) socket.connect()
    }
  })

  return socket
}
