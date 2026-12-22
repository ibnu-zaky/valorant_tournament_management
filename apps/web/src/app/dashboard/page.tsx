'use client'

import { ProtectedRoute } from '../../components/ProtectedRoute'
import { useAuth } from '../../context/AuthContext'

export default function DashboardPage() {
  const { user, logout } = useAuth()

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-white p-6">
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          {user && (
            <div className="space-y-1 text-sm text-gray-700">
              <p><span className="font-medium">Username:</span> {user.username}</p>
              <p><span className="font-medium">Riot ID:</span> {user.riot_id}</p>
              <p><span className="font-medium">Role:</span> {user.role}</p>
            </div>
          )}
          <button onClick={logout} className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white">
            Logout
          </button>
        </div>
      </main>
    </ProtectedRoute>
  )
}
