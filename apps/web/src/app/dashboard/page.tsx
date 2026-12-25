'use client'

import Link from 'next/link'
import { Activity, Settings2, Trophy } from 'lucide-react'
import { ProtectedRoute } from '../../components/ProtectedRoute'
import { useAuth } from '../../context/AuthContext'

export default function DashboardPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'

  return (
    <ProtectedRoute>
      <main className="dashboard-page">
        <section className="dashboard-hero">
          <div>
            <p className="home-eyebrow">{isAdmin ? 'Ruang penyelenggara' : 'Ruang pemain'}</p>
            <h1>Halo, {user?.username ?? 'pemain'}.</h1>
            <p>
              {isAdmin
                ? 'Kelola turnamen komunitas dan pantau jalannya kompetisi.'
                : 'Siap masuk ke pertandingan berikutnya? Temukan turnamen dan ikuti progresmu.'}
            </p>
          </div>
          {user && (
            <div className="dashboard-profile">
              <div className="dashboard-profile-mark">{user.username.slice(0, 1).toUpperCase()}</div>
              <div>
                <strong>{user.riot_id}</strong>
                <span>{user.current_rank.replace(/_/g, ' ')} · {user.role}</span>
              </div>
            </div>
          )}
        </section>

        <div className="dashboard-grid">
          <Link className="dashboard-link-card" href={isAdmin ? '/admin/tournaments' : '/tournaments'}>
            <span className="dashboard-link-icon"><Trophy aria-hidden="true" /></span>
            <span>
              <strong>{isAdmin ? 'Kelola turnamen' : 'Jelajahi turnamen'}</strong>
              <span>{isAdmin ? 'Atur kompetisi dan format pertandingan.' : 'Cari kompetisi yang sedang dibuka.'}</span>
            </span>
          </Link>
          {isAdmin ? (
            <Link className="dashboard-link-card" href="/activity">
              <span className="dashboard-link-icon"><Activity aria-hidden="true" /></span>
              <span>
                <strong>Activity log</strong>
                <span>Tinjau perubahan dan aktivitas penyelenggara.</span>
              </span>
            </Link>
          ) : (
            <Link className="dashboard-link-card" href="/tournaments">
              <span className="dashboard-link-icon"><Settings2 aria-hidden="true" /></span>
              <span>
                <strong>Atur pendaftaran</strong>
                <span>Pilih mode solo, duo, atau daftar bersama tim.</span>
              </span>
            </Link>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}
