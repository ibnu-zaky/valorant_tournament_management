'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '../../../context/AuthContext'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { EyeOff, Eye } from 'lucide-react'

const registerSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  password: z.string().min(8),
  riot_id: z.string().min(3).max(64).regex(/^[^#]+#[^#]+$/),
  current_rank: z.enum([
    'IRON_1','IRON_2','IRON_3','BRONZE_1','BRONZE_2','BRONZE_3','SILVER_1','SILVER_2','SILVER_3',
    'GOLD_1','GOLD_2','GOLD_3','PLATINUM_1','PLATINUM_2','PLATINUM_3','DIAMOND_1','DIAMOND_2','DIAMOND_3',
    'ASCENDANT_1','ASCENDANT_2','ASCENDANT_3','IMMORTAL_1','IMMORTAL_2','IMMORTAL_3','RADIANT',
  ]),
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
    try { await registerUser(data) } catch (err: unknown) { setError(err instanceof Error ? err.message : 'Registration failed') }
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
              <label htmlFor="username">Username</label>
              <input id="username" autoComplete="username" {...register('username')} aria-invalid={Boolean(errors.username)} placeholder="nama_pemain" />
              {errors.username && <span className="auth-error">{errors.username.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="email">Alamat email</label>
              <input id="email" type="email" autoComplete="email" {...register('email')} aria-invalid={Boolean(errors.email)} placeholder="nama@email.com" />
              {errors.email && <span className="auth-error">{errors.email.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <div className="auth-password">
                <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" {...register('password')} aria-invalid={Boolean(errors.password)} placeholder="Minimal 8 karakter" />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
              {errors.password && <span className="auth-error">{errors.password.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="riot_id">Riot ID</label>
              <input id="riot_id" {...register('riot_id')} aria-invalid={Boolean(errors.riot_id)} placeholder="Nama#TAG" />
              {errors.riot_id && <span className="auth-error">{errors.riot_id.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="current_rank">Peringkat sekarang</label>
              <select id="current_rank" {...register('current_rank')} aria-invalid={Boolean(errors.current_rank)}>
                <option value="">Pilih peringkat</option>
                {[
                  'IRON_1','IRON_2','IRON_3','BRONZE_1','BRONZE_2','BRONZE_3','SILVER_1','SILVER_2','SILVER_3',
                  'GOLD_1','GOLD_2','GOLD_3','PLATINUM_1','PLATINUM_2','PLATINUM_3','DIAMOND_1','DIAMOND_2','DIAMOND_3',
                  'ASCENDANT_1','ASCENDANT_2','ASCENDANT_3','IMMORTAL_1','IMMORTAL_2','IMMORTAL_3','RADIANT',
                ].map((rank) => <option key={rank} value={rank}>{rank.replace(/_/g, ' ')}</option>)}
              </select>
              {errors.current_rank && <span className="auth-error">{errors.current_rank.message}</span>}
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
