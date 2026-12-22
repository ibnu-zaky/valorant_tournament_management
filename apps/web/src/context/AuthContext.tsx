'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, User } from '../lib/api'

type AuthContextValue = {
  user: User | null
  loading: boolean
  login: (data: { email: string; password: string }) => Promise<void>
  register: (data: {
    username: string
    email: string
    password: string
    riot_id: string
    current_rank: string
  }) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const initAuth = async () => {
      try {
        const res = await api.me()
        setUser(res.data)
      } catch {
        setUser(null)
      } finally {
        setLoading(false)
      }
    }
    initAuth()
  }, [])

  const login = async (data: { email: string; password: string }) => {
    const res = await api.login(data)
    if (res.data) {
      setUser(res.data.user)
      router.push('/dashboard')
    }
  }

  const register = async (data: {
    username: string
    email: string
    password: string
    riot_id: string
    current_rank: string
  }) => {
    const res = await api.register(data)
    if (res.data) {
      setUser(res.data.user)
      router.push('/dashboard')
    }
  }

  const logout = async () => {
    try {
      await api.logout()
    } catch {
      // clear local state even if server logout fails
    }
    setUser(null)
    router.push('/login')
  }

  const refresh = async () => {
    try {
      const res = await api.me()
      setUser(res.data)
    } catch {
      setUser(null)
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}