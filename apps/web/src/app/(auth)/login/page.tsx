'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '../../../context/AuthContext'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff } from 'lucide-react'

const loginSchema = z.object({
  email: z.string().email('Masukkan alamat email yang valid.'),
  password: z.string().min(8, 'Kata sandi harus memiliki minimal 8 karakter.'),
})

type LoginForm = z.infer<typeof loginSchema>

export default function LoginPage() {
  const { login, user, loading } = useAuth()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard')
  }, [loading, user, router])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data: LoginForm) => {
    setError(null)
    try {
      await login(data)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.')
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-wrap">
        <section className="auth-card">
          <p className="home-eyebrow">Selamat datang kembali</p>
          <h1>Masuk ke <span className="text-gold">arena.</span></h1>
          <p>Gunakan akun komunitasmu untuk melihat turnamen dan jadwal pertandingan.</p>
          <form className="auth-form" onSubmit={handleSubmit(onSubmit)}>
            {error && <div className="auth-error-box" role="alert">{error}</div>}
            <div className="auth-field">
              <label htmlFor="email">Alamat email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                {...register('email')}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
                placeholder="nama@email.com"
              />
              {errors.email && <span id="email-error" className="auth-error">{errors.email.message}</span>}
            </div>
            <div className="auth-field">
              <label htmlFor="password">Kata sandi</label>
              <div className="auth-password">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  {...register('password')}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                  placeholder="Masukkan kata sandi"
                />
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
            <button type="submit" disabled={isSubmitting} className="app-button auth-submit">
              {isSubmitting ? 'Sedang masuk…' : 'Masuk ke dashboard'}
            </button>
          </form>
          <div className="auth-divider" />
          <p className="auth-footer">
            Belum punya akun? <Link href="/register">Daftar sebagai pemain</Link>
          </p>
        </section>
      </div>
    </main>
  )
}