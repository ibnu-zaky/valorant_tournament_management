'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Shield,
  Swords,
  Trophy,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

type NavItem = {
  href: string
  label: string
  icon: LucideIcon
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { user, loading, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const isAdmin = user?.role === 'ADMIN'
  const isAuthPage = pathname === '/login' || pathname === '/register'
  const tournamentId =
    pathname.startsWith('/admin/tournaments/') &&
    pathname.split('/')[3] !== 'new'
      ? pathname.split('/')[3]
      : null
  const matchId = pathname.startsWith('/matches/') ? pathname.split('/')[2] : null

  const primaryItems: NavItem[] = [
    { href: '/', label: 'Beranda', icon: LayoutDashboard },
    { href: '/tournaments', label: 'Turnamen', icon: Trophy },
    ...(user ? [{ href: '/dashboard', label: 'Dashboard', icon: UserRound }] : []),
  ]
  const adminItems: NavItem[] = isAdmin
    ? [
        { href: '/admin/tournaments', label: 'Kelola turnamen', icon: Shield },
        { href: '/activity', label: 'Activity log', icon: Activity },
      ]
    : []
  const tournamentItems: NavItem[] = tournamentId
    ? [
        { href: `/admin/tournaments/${tournamentId}/edit`, label: 'Pengaturan', icon: Shield },
        { href: `/admin/tournaments/${tournamentId}/balance`, label: 'Susun tim', icon: UserRound },
        { href: `/admin/tournaments/${tournamentId}/bracket`, label: 'Bracket', icon: Trophy },
        { href: `/admin/tournaments/${tournamentId}/league`, label: 'Jadwal liga', icon: CalendarDays },
        { href: `/admin/tournaments/${tournamentId}/vct`, label: 'VCT', icon: Swords },
      ]
    : []
  const matchItems: NavItem[] = matchId
    ? [
        { href: `/matches/${matchId}`, label: 'Detail match', icon: Swords },
        { href: `/matches/${matchId}/veto`, label: 'Map veto', icon: Trophy },
        { href: `/matches/${matchId}/ocr`, label: 'Verifikasi OCR', icon: Activity },
      ]
    : []
  const mobileItems = isAdmin
    ? [primaryItems[0], primaryItems[1], ...adminItems]
    : primaryItems

  function renderNavItem(item: NavItem, compact = false) {
    const Icon = item.icon
    const active = isActive(pathname, item.href)
    return (
      <Link
        key={`${item.href}-${item.label}`}
        href={item.href}
        className={compact ? 'mobile-nav-link' : 'side-link'}
        aria-current={active ? 'page' : undefined}
        onClick={() => setMenuOpen(false)}
      >
        <Icon aria-hidden="true" />
        <span>{item.label}</span>
        {!compact && active && <ArrowUpRight className="nav-current-icon" aria-hidden="true" />}
      </Link>
    )
  }

  return (
    <div className={`app-shell${isAuthPage ? ' app-shell-auth' : ''}`}>
      <a className="skip-link" href="#main-content">Lewati ke konten utama</a>
      <header className="app-topbar">
        <Link className="brand" href="/" aria-label="TourneyHQ, beranda">
          <span className="brand-mark" aria-hidden="true">V</span>
          <span className="brand-name">
            Tourney<span className="text-gold">HQ</span>
            <small>COMMUNITY CIRCUIT</small>
          </span>
        </Link>

        <nav className={`top-links${menuOpen ? ' open' : ''}`} aria-label="Navigasi utama">
          {primaryItems.map((item) => renderNavItem(item))}
        </nav>

        <div className="top-actions">
          {user ? (
            <>
              <span className="account-chip">
                <span className="account-avatar">{user.username.slice(0, 1).toUpperCase()}</span>
                <span className="account-copy">
                  <strong>{user.username}</strong>
                  <small>{isAdmin ? 'ADMIN' : 'PLAYER'}</small>
                </span>
              </span>
              <button className="account-action" type="button" onClick={() => void logout()}>
                <LogOut aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </>
          ) : !loading ? (
            <Link className="btn small" href="/login">
              <LogIn aria-hidden="true" />
              Masuk
            </Link>
          ) : (
            <span className="account-loading" aria-label="Memeriksa sesi" />
          )}
          <button
            className="menu-button"
            type="button"
            aria-label={menuOpen ? 'Tutup navigasi' : 'Buka navigasi'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
      </header>

      <div className="app-workspace">
        <aside className="app-sidebar" aria-label="Navigasi samping">
          <p className="sidebar-label">{isAdmin ? 'Administrasi' : 'Ruang pemain'}</p>
          {primaryItems.map((item) => renderNavItem(item))}
          {adminItems.length > 0 && (
            <>
              <p className="sidebar-label sidebar-section-label">Penyelenggara</p>
              {adminItems.map((item) => renderNavItem(item))}
            </>
          )}
          {tournamentItems.length > 0 && (
            <>
              <p className="sidebar-label sidebar-section-label">Turnamen</p>
              {tournamentItems.map((item) => renderNavItem(item))}
            </>
          )}
          {matchItems.length > 0 && (
            <>
              <p className="sidebar-label sidebar-section-label">Pertandingan</p>
              {matchItems.map((item) => renderNavItem(item))}
            </>
          )}
          <div className="sidebar-note">
            Kelola kompetisi komunitas dan ikuti setiap match dari satu arena.
          </div>
        </aside>
        <div className="app-content" id="main-content">{children}</div>
      </div>

      <nav className="app-mobile-nav" aria-label="Navigasi mobile">
        {mobileItems.map((item) => renderNavItem(item, true))}
      </nav>
    </div>
  )
}
