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
  member_riot_ids: z
    .array(z.string().trim().min(3).max(64).regex(riotIdPattern, 'Gunakan format Nama#TAG.'))
    .length(5),
  sub_riot_ids: z
    .array(z.string().trim().max(64).regex(riotIdPattern, 'Gunakan format Nama#TAG.').or(z.literal('')))
    .length(2),
})

type FormValues = z.infer<typeof schema>

function requiredRiotId(label: string) {
  return z.string().trim().min(3, `${label} wajib diisi.`).max(64).regex(riotIdPattern, 'Gunakan format Nama#TAG.')
}

function RiotIdField({
  id,
  value,
  onChange,
  label,
  required,
  error,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  label: string
  required?: boolean
  error?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}
      </label>
      <div className="mt-1">
        <RiotIdAutocomplete
          id={id}
          value={value}
          onChange={onChange}
          placeholder="Player#TAG"
          required={required}
          invalid={Boolean(error)}
          ariaDescribedBy={error ? `${id}-error` : undefined}
        />
      </div>
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  )
}

export default function PartyRegistrationPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [serverError, setServerError] = useState<string | null>(null)
  const [serverSuccess, setServerSuccess] = useState<string | null>(null)

  const {
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(
      z.object({
        member_riot_ids: z.tuple([
          requiredRiotId('Anggota 1'),
          requiredRiotId('Anggota 2'),
          requiredRiotId('Anggota 3'),
          requiredRiotId('Anggota 4'),
          requiredRiotId('Anggota 5'),
        ]),
        sub_riot_ids: z.tuple([
          z.string().trim().regex(riotIdPattern, 'Gunakan format Nama#TAG.').or(z.literal('')),
          z.string().trim().regex(riotIdPattern, 'Gunakan format Nama#TAG.').or(z.literal('')),
        ]),
      })
    ),
    defaultValues: { member_riot_ids: ['', '', '', '', ''], sub_riot_ids: ['', ''] },
  })

  const values = watch()

  const onSubmit = async (data: FormValues) => {
    setServerError(null)
    setServerSuccess(null)
    try {
      await api.tournaments.registerParty(params.id, {
        member_riot_ids: data.member_riot_ids,
        sub_riot_ids: data.sub_riot_ids.filter((s) => s.trim().length > 0),
      })
      setServerSuccess('Tim berhasil didaftarkan.')
      router.push(`/tournaments/${params.id}`)
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Pendaftaran gagal.')
    }
  }

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-2xl space-y-6">
          <header>
            <a href={`/tournaments/${params.id}`} className="text-sm text-blue-600 hover:underline">
              ← Kembali ke turnamen
            </a>
            <h1 className="mt-2 text-2xl font-bold text-gray-900">Pendaftaran tim</h1>
            <p className="mt-1 text-sm text-gray-600">Daftarkan 5 pemain utama dan maksimal 2 pemain cadangan.</p>
          </header>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 rounded-xl border bg-white p-6">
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

            <fieldset className="space-y-4">
              <legend className="text-sm font-semibold text-gray-900">Pemain utama (wajib 5 orang)</legend>
              {Array.from({ length: 5 }).map((_, index) => (
                <RiotIdField
                  key={`member-${index}`}
                  id={`member-${index}`}
                  label={`Anggota ${index + 1}`}
                  required
                  value={values.member_riot_ids[index] ?? ''}
                  onChange={(v) =>
                    setValue(`member_riot_ids.${index}` as `member_riot_ids.${number}`, v, {
                      shouldValidate: true,
                    })
                  }
                  error={errors.member_riot_ids?.[index]?.message}
                />
              ))}
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="text-sm font-semibold text-gray-900">Pemain cadangan (opsional)</legend>
              {Array.from({ length: 2 }).map((_, index) => (
                <RiotIdField
                  key={`sub-${index}`}
                  id={`sub-${index}`}
                  label={`Cadangan ${index + 1}`}
                  value={values.sub_riot_ids[index] ?? ''}
                  onChange={(v) =>
                    setValue(`sub_riot_ids.${index}` as `sub_riot_ids.${number}`, v, {
                      shouldValidate: true,
                    })
                  }
                  error={errors.sub_riot_ids?.[index]?.message}
                />
              ))}
            </fieldset>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Mendaftarkan…' : 'Daftarkan tim'}
            </button>
          </form>
        </div>
      </main>
    </ProtectedRoute>
  )
}
