'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useRouter } from 'next/navigation'
import { TOURNAMENT_FORMATS, REGISTRATION_MODES, Tournament } from '../lib/api'
import { api } from '../lib/api'

const tournamentSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().max(1000).optional(),
  format: z.enum(TOURNAMENT_FORMATS),
  registration_mode: z.enum(REGISTRATION_MODES),
})

type TournamentFormValues = z.infer<typeof tournamentSchema>

type TournamentFormProps = {
  tournament?: Tournament | null
  onSaved?: () => void
}

export function TournamentForm({ tournament, onSaved }: TournamentFormProps) {
  const router = useRouter()
  const isEditMode = !!tournament
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<TournamentFormValues>({
    resolver: zodResolver(tournamentSchema),
    defaultValues: {
      title: tournament?.title ?? '',
      description: tournament?.description ?? '',
      format: tournament?.format ?? 'KNOCKOUT_SINGLE',
      registration_mode: tournament?.registration_mode ?? 'SOLO_DUO_BALANCED',
    },
  })

  const onSubmit = async (values: TournamentFormValues) => {
    setError(null)
    const payload = {
      ...values,
      description: values.description || undefined,
    }
    try {
      if (isEditMode && tournament) {
        await api.tournaments.update(tournament.id, payload)
        if (onSaved) onSaved()
        else router.push('/admin/tournaments')
      } else {
        const res = await api.tournaments.create(payload)
        if (onSaved) onSaved()
        else router.push(`/admin/tournaments/${res.data.id}/edit`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save tournament')
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-xl border bg-white p-6">
      {error && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div>
        <label htmlFor="title" className="block text-sm font-medium text-gray-700">
          Title
        </label>
        <input
          id="title"
          type="text"
          {...register('title')}
          placeholder="e.g. Weekend Cup"
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />
        {errors.title && <p className="mt-1 text-sm text-red-600">{errors.title.message}</p>}
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-gray-700">
          Description
        </label>
        <textarea
          id="description"
          rows={3}
          {...register('description')}
          placeholder="Optional description"
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />
        {errors.description && <p className="mt-1 text-sm text-red-600">{errors.description.message}</p>}
      </div>

      <div>
        <label htmlFor="format" className="block text-sm font-medium text-gray-700">
          Format
        </label>
        <select
          id="format"
          {...register('format')}
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          {TOURNAMENT_FORMATS.map((f) => (
            <option key={f} value={f}>
              {f.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        {errors.format && <p className="mt-1 text-sm text-red-600">{errors.format.message}</p>}
      </div>

      <div>
        <label htmlFor="registration_mode" className="block text-sm font-medium text-gray-700">
          Registration mode
        </label>
        <select
          id="registration_mode"
          {...register('registration_mode')}
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          {REGISTRATION_MODES.map((m) => (
            <option key={m} value={m}>
              {m.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        {errors.registration_mode && (
          <p className="mt-1 text-sm text-red-600">{errors.registration_mode.message}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {isSubmitting ? 'Saving...' : isEditMode ? 'Update tournament' : 'Create tournament'}
      </button>
    </form>
  )
}