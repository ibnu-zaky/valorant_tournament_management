'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '../../../context/AuthContext'
import { useRouter } from 'next/navigation'
import { EyeOff, Eye, Mail, Lock, AlertCircle, User as UserIcon } from 'lucide-react'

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
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4">
      <div className="max-w-md w-full space-y-8">
        <div>
          <h2 className="text-center text-3xl font-extrabold text-gray-900">Create your account</h2>
          <p className="mt-2 text-center text-sm text-gray-600">Already have an account? <a href="/login" className="font-medium text-blue-600">Sign in</a></p>
        </div>
        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          {error && <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 p-3 rounded-lg"><AlertCircle className="w-4 h-4" /><span>{error}</span></div>}
          <div><label className="block text-sm font-medium text-gray-700">Username</label><div className="relative mt-1"><UserIcon className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" /><input {...register('username')} className="w-full border rounded-md py-2 pl-9 pr-3" placeholder="username" /></div>{errors.username && <p className="text-sm text-red-600">{errors.username.message}</p>}</div>
          <div><label className="block text-sm font-medium text-gray-700">Email</label><div className="relative mt-1"><Mail className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" /><input {...register('email')} type="email" className="w-full border rounded-md py-2 pl-9 pr-3" placeholder="email@example.com" /></div>{errors.email && <p className="text-sm text-red-600">{errors.email.message}</p>}</div>
          <div><label className="block text-sm font-medium text-gray-700">Password</label><div className="relative mt-1"><Lock className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" /><input {...register('password')} type={showPassword?'text':'password'} className="w-full border rounded-md py-2 pl-9 pr-10" placeholder="Password" /><button type="button" onClick={()=>setShowPassword(!showPassword)} className="absolute right-3 top-2.5 text-gray-400">{showPassword?<EyeOff className="w-4 h-4"/>:<Eye className="w-4 h-4"/>}</button></div>{errors.password && <p className="text-sm text-red-600">{errors.password.message}</p>}</div>
          <div><label className="block text-sm font-medium text-gray-700">Riot ID</label><div className="relative mt-1"><UserIcon className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" /><input {...register('riot_id')} className="w-full border rounded-md py-2 pl-9 pr-3" placeholder="Player#TAG" /></div>{errors.riot_id && <p className="text-sm text-red-600">{errors.riot_id.message}</p>}</div>
          <div><label className="block text-sm font-medium text-gray-700">Current rank</label><select {...register('current_rank')} className="mt-1 w-full border rounded-md py-2 px-3"><option value="">Select rank</option>{['IRON_1','IRON_2','IRON_3','BRONZE_1','BRONZE_2','BRONZE_3','SILVER_1','SILVER_2','SILVER_3','GOLD_1','GOLD_2','GOLD_3','PLATINUM_1','PLATINUM_2','PLATINUM_3','DIAMOND_1','DIAMOND_2','DIAMOND_3','ASCENDANT_1','ASCENDANT_2','ASCENDANT_3','IMMORTAL_1','IMMORTAL_2','IMMORTAL_3','RADIANT'].map(r=><option key={r} value={r}>{r.replace(/_/g,' ')}</option>)}</select>{errors.current_rank && <p className="text-sm text-red-600">{errors.current_rank.message}</p>}</div>
          <button type="submit" disabled={isSubmitting} className="w-full py-2 px-4 rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50">{isSubmitting?'Creating...':'Create account'}</button>
        </form>
      </div>
    </div>
  )
}
