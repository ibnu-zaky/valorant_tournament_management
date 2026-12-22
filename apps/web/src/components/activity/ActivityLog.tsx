'use client'

import { useState } from 'react'
import { api, ActivityLog as ActivityLogItem } from '../../lib/api'

type Filters = {
  action: string
  entityType: string
  userId: string
  dateFrom: string
  dateTo: string
}

const empty: Filters = { action: '', entityType: '', userId: '', dateFrom: '', dateTo: '' }

export function ActivityLog() {
  const [items, setItems] = useState<ActivityLogItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<Filters>(empty)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const limit = 20

  const load = async (p = page, f = filters) => {
    try {
      setLoading(true)
      setError(null)
      const res = await api.activity.list({
        page: p,
        limit,
        action: f.action || undefined,
        entityType: f.entityType || undefined,
        userId: f.userId || undefined,
        dateFrom: f.dateFrom || undefined,
        dateTo: f.dateTo || undefined,
      })
      if (res.success && res.data) {
        setItems(res.data.items || [])
        setTotal(res.data.total || 0)
        setPage(res.data.page || p)
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load activity')
    } finally {
      setLoading(false)
    }
  }

  const onChange = (key: keyof Filters, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="space-y-4">
      <section className="rounded-lg border bg-white p-4">
        <form
          className="grid grid-cols-1 gap-3 md:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault()
            void load(1)
          }}
        >
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">Action</span>
            <input value={filters.action} onChange={(e) => onChange('action', e.target.value)} className="w-full rounded border px-2 py-1.5" placeholder="CREATE_TOURNAMENT" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">Entity type</span>
            <input value={filters.entityType} onChange={(e) => onChange('entityType', e.target.value)} className="w-full rounded border px-2 py-1.5" placeholder="Tournament" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">User ID</span>
            <input value={filters.userId} onChange={(e) => onChange('userId', e.target.value)} className="w-full rounded border px-2 py-1.5" placeholder="uuid" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">From</span>
            <input type="date" value={filters.dateFrom} onChange={(e) => onChange('dateFrom', e.target.value)} className="w-full rounded border px-2 py-1.5" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">To</span>
            <input type="date" value={filters.dateTo} onChange={(e) => onChange('dateTo', e.target.value)} className="w-full rounded border px-2 py-1.5" />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" className="rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
              Filter
            </button>
            <button
              type="button"
              onClick={() => { setFilters(empty); void load(1, empty) }}
              className="rounded-md border px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
            >
              Clear
            </button>
          </div>
        </form>
      </section>

      {error && <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-500">No activity found.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b bg-gray-50 text-left text-xs uppercase tracking-wider text-gray-500">
                <th className="p-3">Time</th>
                <th className="p-3">Action</th>
                <th className="p-3">Entity</th>
                <th className="p-3">Entity ID</th>
                <th className="p-3">User</th>
                <th className="p-3">Metadata</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className="border-b align-top">
                  <td className="whitespace-nowrap p-3 text-gray-600">{new Date(a.created_at).toLocaleString()}</td>
                  <td className="p-3 font-medium text-gray-900">{a.action}</td>
                  <td className="p-3 text-gray-700">{a.entity_type}</td>
                  <td className="p-3 font-mono text-xs text-gray-500">{a.entity_id}</td>
                  <td className="p-3 font-mono text-xs text-gray-500">{a.user_id}</td>
                  <td className="max-w-xs p-3">
                    <pre className="overflow-auto whitespace-pre-wrap text-xs text-gray-600">{a.metadata_json ? JSON.stringify(a.metadata_json) : '-'}</pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-gray-600">
        <span>{total} total</span>
        <div className="flex items-center gap-2">
          <button type="button" disabled={page <= 1 || loading} onClick={() => void load(page - 1)} className="rounded border px-3 py-1 disabled:opacity-50">Prev</button>
          <span>Page {page} / {totalPages}</span>
          <button type="button" disabled={page >= totalPages || loading} onClick={() => void load(page + 1)} className="rounded border px-3 py-1 disabled:opacity-50">Next</button>
        </div>
      </div>
    </div>
  )
}
