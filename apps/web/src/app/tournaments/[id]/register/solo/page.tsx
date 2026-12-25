'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { RiotIdAutocomplete } from '../../../../../components/RiotIdAutocomplete'
import { api } from '../../../../../lib/api'

const riotIdPattern = /^[^#]+#[^#]+$/

const schema = z.object({
  riot_id: z.string().trim().min(3, 'Riot ID wajib diisi.').max(64).regex(riotIdPattern, 'Gunakan format Nama#TAG.'),
  duo_partner_riot_id: z
    .string()
    .trim()
    .max(64)
    .regex(riotIdPattern, 'Gunakan format Nama#TAG.')
    .or(z.literal('')),
})

type FormValues = z.infer<typeof schema>

export default function SoloRegistrationPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverSuccess, setServerSuccess] = useState<string | null>(null)

  const {
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { riot_id: '', duo_partner_riot_id: '' },
  })

  const values = watch()

  const onSubmit = async (data: FormValues) => {
    setServerError(null)
    setServerSuccess(null)
    try {
      const body = data.duo_partner_riot_id.trim()
        ? { riot_id: data.riot_id, duo_partner_riot_id: data.duo_partner_riot_id }
        : { riot_id: data.riot_id }
      await api.tournaments.registerSolo(params.id, body)
      setServerSuccess('Pendaftaran berhasil dikirim.')
      router.push(`/tournaments/${params.id}`)
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Pendaftaran gagal.')
    }
  }

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-xl space-y-6">
          <header>
            <a href={`/tournaments/${params.id}`} className="text-sm text-blue-600 hover:underline">
              ← Kembali ke turnamen
            </a>
            <h1 className="mt-2 text-2xl font-bold text-gray-900">Pendaftaran solo / duo</h1>
            <p className="mt-1 text-sm text-gray-600">Daftarkan dirimu dan, jika perlu, satu partner duo.</p>
          </header>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border bg-white p-6">
            {serverError && (
              <div className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
                {serverError}
              </div>
            )}
            {serverSuccess && (
              <div className="rounded-md bg-green-50 p-3 text-sm text-green-700" role="status">
                {serverSuccess}
              </div>
            )}

            <div>
              <label htmlFor="riot_id" className="block text-sm font-medium text-gray-700">
                Riot ID kamu
              </label>
              <div className="mt-1">
                <RiotIdAutocomplete
                  id="riot_id"
                  value={values.riot_id}
                  onChange={(v) => setValue('riot_id', v, { shouldValidate: true })}
                  placeholder="Player#TAG"
                  required
                  invalid={Boolean(errors.riot_id)}
                  ariaDescribedBy={errors.riot_id ? 'riot-id-error' : undefined}
                />
              </div>
              {errors.riot_id && <p id="riot-id-error" className="mt-1 text-sm text-red-600">{errors.riot_id.message}</p>}
            </div>

            <div>
              <label htmlFor="duo_partner_riot_id" className="block text-sm font-medium text-gray-700">
                Riot ID partner duo (opsional)
              </label>
              <div className="mt-1">
                <RiotIdAutocomplete
                  id="duo_partner_riot_id"
                  value={values.duo_partner_riot_id ?? ''}
                  onChange={(v) => setValue('duo_partner_riot_id', v, { shouldValidate: true })}
                  placeholder="Partner#TAG"
                  invalid={Boolean(errors.duo_partner_riot_id)}
                  ariaDescribedBy={errors.duo_partner_riot_id ? 'duo-partner-error' : undefined}
                />
              </div>
              {errors.duo_partner_riot_id && (
                <p id="duo-partner-error" className="mt-1 text-sm text-red-600">{errors.duo_partner_riot_id.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Mendaftarkan…' : 'Daftar'}
            </button>
          </form>
        </div>
      </main>
    </ProtectedRoute>
  )
}
