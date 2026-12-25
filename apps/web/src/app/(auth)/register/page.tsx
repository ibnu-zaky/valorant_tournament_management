'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '../../../context/AuthContext'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { EyeOff, Eye } from 'lucide-react'
import domain from '@valorant-tournament/shared'

const registerSchema = z.object({
  username: z.string().min(3, 'Nama pengguna minimal 3 karakter.').max(32, 'Nama pengguna maksimal 32 karakter.').regex(/^[a-zA-Z0-9_]+$/, 'Gunakan huruf, angka, atau garis bawah.'),
  email: z.string().email('Masukkan alamat email yang valid.'),
  password: z.string().min(8, 'Kata sandi harus memiliki minimal 8 karakter.'),
  riot_id: z.string().min(3, 'Riot ID wajib diisi.').max(64).regex(/^[^#]+#[^#]+$/, 'Gunakan format Nama#TAG.'),
  current_rank: z.enum(domain.RANKS, { errorMap: () => ({ message: 'Pilih peringkat saat ini.' }) }),
})

type RegisterForm = z.infer<typeof registerSchema>

export default function RegisterPage() {
  const { register: registerUser, user, loading } = useAuth()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) })

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard')
  }, [loading, user, router])

  const onSubmit = async (data: RegisterForm) => {
    setError(null)
    try { await registerUser(data) } catch (err: unknown) { setError(err instanceof Error ? err.message : 'Gagal membuat akun.') }
  }

  return (
    <main className="auth-page">
      <div className="auth-wrap auth-wrap-wide">
        <section className="auth-card">
          <p className="home-eyebrow">Buat akun pemain</p>
          <h1>Mulai dari <span className="text-gold">profilmu.</span></h1>
          <p>Daftarkan akun dan Riot ID untuk mulai mengikuti turnamen komunitas.</p>
          <form className="auth-form" onSubmit={handleSubmit(onSubmit)}>
            {error && <div className="auth-error-box" role="alert">{error}</div>}
            <div className="auth-field">
              <label htmlFor="username">Nama pengguna</label>
              <input id="username" autoComplete="username" required {...register('username')} aria-invalid={Boolean(errors.username)} aria-describedby={errors.username ? 'username-error' : undefined} placeholder="nama_pemain" />
              {errors.username && <span id="username-error" className="auth-error">{errors.username.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="email">Alamat email</label>
              <input id="email" type="email" autoComplete="email" required {...register('email')} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'email-error' : undefined} placeholder="nama@email.com" />
              {errors.email && <span id="email-error" className="auth-error">{errors.email.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="password">Kata sandi</label>
              <div className="auth-password">
                <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required {...register('password')} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'password-error' : undefined} placeholder="Minimal 8 karakter" />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
              {errors.password && <span id="password-error" className="auth-error">{errors.password.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="riot_id">Riot ID</label>
              <input id="riot_id" required {...register('riot_id')} aria-invalid={Boolean(errors.riot_id)} aria-describedby={errors.riot_id ? 'riot-id-error' : undefined} placeholder="Nama#TAG" />
              {errors.riot_id && <span id="riot-id-error" className="auth-error">{errors.riot_id.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="current_rank">Peringkat sekarang</label>
              <select id="current_rank" required {...register('current_rank')} aria-invalid={Boolean(errors.current_rank)} aria-describedby={errors.current_rank ? 'current-rank-error' : undefined}>
                <option value="">Pilih peringkat</option>
                {domain.RANKS.map((rank) => <option key={rank} value={rank}>{rank.replace(/_/g, ' ')}</option>)}
              </select>
              {errors.current_rank && <span id="current-rank-error" className="auth-error">{errors.current_rank.message}</span>}
            </div>
            <button type="submit" disabled={isSubmitting} className="app-button auth-submit">
              {isSubmitting ? 'Membuat akun…' : 'Buat akun pemain'}
            </button>
          </form>
          <div className="auth-divider" />
          <p className="auth-footer">
            Sudah punya akun? <Link href="/login">Masuk di sini</Link>
          </p>
        </section>
      </div>
    </main>
  )
}
