'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Activity, Settings2, Trophy } from 'lucide-react'
import { ProtectedRoute } from '../../components/ProtectedRoute'
import { useAuth } from '../../context/AuthContext'
import { api, Tournament } from '../../lib/api'

const statusLabels: Record<Tournament['status'], string> = {
  OPEN: 'Pendaftaran dibuka',
  ONGOING: 'Sedang berlangsung',
  COMPLETED: 'Selesai',
}

export default function DashboardPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [loadingTournaments, setLoadingTournaments] = useState(true)
  const [tournamentsError, setTournamentsError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadTournaments() {
      try {
        const response = await api.tournaments.list()
        if (active) setTournaments(response.data)
      } catch (error: unknown) {
        if (active) {
          setTournamentsError(
            error instanceof Error ? error.message : 'Gagal memuat daftar turnamen.'
          )
        }
      } finally {
        if (active) setLoadingTournaments(false)
      }
    }

    void loadTournaments()
    return () => {
      active = false
    }
  }, [])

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

        <section className="dashboard-tournaments" aria-labelledby="dashboard-tournaments-title">
          <div className="dashboard-tournaments-heading">
            <div>
              <p className="home-eyebrow">Kompetisi komunitas</p>
              <h2 id="dashboard-tournaments-title">Daftar turnamen</h2>
            </div>
            <Link href="/tournaments">Lihat semua turnamen <span aria-hidden="true">→</span></Link>
          </div>

          {loadingTournaments ? (
            <p className="dashboard-tournaments-state" role="status">Memuat daftar turnamen…</p>
          ) : tournamentsError ? (
            <p className="dashboard-tournaments-state error" role="alert">{tournamentsError}</p>
          ) : tournaments.length === 0 ? (
            <div className="dashboard-tournaments-state">
              <p>Belum ada turnamen yang tersedia.</p>
              <Link href="/tournaments">Lihat halaman turnamen</Link>
            </div>
          ) : (
            <div className="dashboard-tournament-list">
              {tournaments.map((tournament) => (
                <Link
                  className="dashboard-tournament-card"
                  href={`/tournaments/${tournament.id}`}
                  key={tournament.id}
                >
                  <span className="dashboard-tournament-copy">
                    <strong>{tournament.title}</strong>
                    <span>
                      {tournament.format.replace(/_/g, ' ')} ·{' '}
                      {tournament.registration_mode.replace(/_/g, ' ')}
                    </span>
                  </span>
                  <span className={`dashboard-tournament-status ${tournament.status.toLowerCase()}`}>
                    {statusLabels[tournament.status]}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </ProtectedRoute>
  )
}
