'use client'

import { useMemo, useState } from 'react'
import { Standing } from '../../lib/api'

type SortKey = 'name' | 'played' | 'wins' | 'draws' | 'losses' | 'round_differential' | 'points'

type Row = Standing & { played: number }

function sortRows(rows: Row[], key: SortKey, dir: 'asc' | 'desc') {
  const sorted = [...rows].sort((a, b) => {
    const av = a[key]
    const bv = b[key]
    if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv)
    return Number(av) - Number(bv)
  })
  return dir === 'asc' ? sorted : sorted.reverse()
}

export function LeagueStandingsTable({ standings }: { standings: Standing[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('points')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')

  const rows = useMemo(() => {
    const base: Row[] = standings.map((s) => ({
      ...s,
      played: s.wins + s.draws + s.losses,
    }))
    return sortRows(base, sortKey, dir)
  }, [standings, sortKey, dir])

  function toggle(key: SortKey) {
    if (sortKey === key) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  function head(label: string, key: SortKey) {
    const active = sortKey === key
    const arrow = active ? (dir === 'asc' ? ' ↑' : ' ↓') : ''
    return (
      <th className="p-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
        <button type="button" onClick={() => toggle(key)} className="hover:text-gray-900">
          {label}
          {arrow}
        </button>
      </th>
    )
  }

  return (
    <section className="rounded-lg border bg-white p-4">
      <h2 className="text-lg font-semibold text-gray-900 mb-3">Standings</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">No standings yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="p-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">#</th>
                {head('Team', 'name')}
                {head('P', 'played')}
                {head('W', 'wins')}
                {head('D', 'draws')}
                {head('L', 'losses')}
                {head('RD', 'round_differential')}
                {head('Pts', 'points')}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.id} className="border-b border-gray-100">
                  <td className="p-3 text-gray-500">{idx + 1}</td>
                  <td className="p-3 font-medium text-gray-900">{r.name || r.id}</td>
                  <td className="p-3 text-gray-700">{r.played}</td>
                  <td className="p-3 text-gray-700">{r.wins}</td>
                  <td className="p-3 text-gray-700">{r.draws}</td>
                  <td className="p-3 text-gray-700">{r.losses}</td>
                  <td className="p-3 text-gray-700">{r.round_differential}</td>
                  <td className="p-3 font-semibold text-gray-900">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}