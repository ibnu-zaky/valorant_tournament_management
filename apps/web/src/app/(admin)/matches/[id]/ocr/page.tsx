'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { useParams, useRouter } from 'next/navigation'
import { ProtectedRoute } from '../../../../../components/ProtectedRoute'
import { useAuth } from '../../../../../context/AuthContext'
import { api, MatchDetail, OcrParseResult } from '../../../../../lib/api'
import { OCRVerificationTable, EditableOcrRow, makeRow } from '../../../../../components/ocr/OCRVerificationTable'

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const res = String(reader.result || '')
      const base64 = res.includes(',') ? res.split(',')[1] : res
      resolve(base64)
    }
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

export default function MatchOcrPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const matchId = params.id

  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [parsing, setParsing] = useState(false)
  const [committing, setCommitting] = useState(false)
  const [parseResult, setParseResult] = useState<OcrParseResult | null>(null)
  const [rows, setRows] = useState<EditableOcrRow[]>([])
  const [mapName, setMapName] = useState('')
  const [teamAScore, setTeamAScore] = useState<number>(0)
  const [teamBScore, setTeamBScore] = useState<number>(0)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        const res = await api.matches.get(matchId)
        if (cancelled) return
        if (res.success) setMatch(res.data)
        else setError('Match not found')
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Failed to load match')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [matchId])

  useEffect(() => {
    if (!file) { setPreviewUrl(null); return }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const playerOptions = useMemo(() => {
    if (!match) return []
    const opts: { user_id: string; ign: string; team_id: string; team_name: string }[] = []
    for (const m of match.team_a?.members ?? []) {
      opts.push({ user_id: m.user.id, ign: m.user.riot_id, team_id: match.team_a!.id, team_name: match.team_a?.name ?? 'A' })
    }
    for (const m of match.team_b?.members ?? []) {
      opts.push({ user_id: m.user.id, ign: m.user.riot_id, team_id: match.team_b!.id, team_name: match.team_b?.name ?? 'B' })
    }
    return opts
  }, [match])

  const parse = async () => {
    if (!file) { setError('Select a screenshot first'); return }
    setError(null)
    setSuccessMsg(null)
    setParsing(true)
    try {
      const base64 = await fileToBase64(file)
      const res = await api.matches.ocrParse(matchId, base64)
      if (!res.success) throw new Error('Parse failed')
      setParseResult(res.data)
      setTeamAScore(Number(res.data.team_a_score ?? 0))
      setTeamBScore(Number(res.data.team_b_score ?? 0))
      const mapped = (res.data.players || []).map((p, i) => makeRow(p, playerOptions, i))
      setRows(mapped)
    } catch (e: any) {
      setError(e.message || 'OCR parse failed')
    } finally {
      setParsing(false)
    }
  }

  const commit = async () => {
    setError(null)
    setSuccessMsg(null)
    if (!rows.length) { setError('No rows to commit'); return }
    if (!mapName.trim()) { setError('Map name is required'); return }
    for (const r of rows) {
      if (!r.user_id) { setError('All rows must have a player selected'); return }
      if (!r.team_id) { setError('All rows must have a team'); return }
      if (!r.agent_played.trim()) { setError(`Agent required for ${r.ign || r.user_id}`); return }
    }
    setCommitting(true)
    try {
      const body = {
        map_name: mapName.trim(),
        team_a_score: teamAScore,
        team_b_score: teamBScore,
        players: rows.map((r) => ({
          user_id: r.user_id,
          team_id: r.team_id,
          agent_played: r.agent_played.trim(),
          acs: Number(r.acs),
          kills: Number(r.kills),
          deaths: Number(r.deaths),
          assists: Number(r.assists),
          first_bloods: Number(r.first_bloods),
        })),
      }
      const res = await api.matches.ocrCommit(matchId, body)
      if (!res.success) throw new Error('Commit failed')
      setSuccessMsg(
        `Saved ${res.data.stats_count} player stats for ${mapName.trim()}. Series: ${res.data.team_a_score}-${res.data.team_b_score}.` +
        (res.data.match_completed ? ' Match completed.' : ' Match remains live.'),
      )
    } catch (e: any) {
      setError(e.message || 'Commit failed')
    } finally {
      setCommitting(false)
    }
  }

  if (!user || user.role !== 'ADMIN') {
    router.replace('/dashboard')
    return null
  }

  const lowConf = rows.filter((r) => r.confidence < 0.7).length

  return (
    <ProtectedRoute>
      <main className="min-h-screen bg-gray-50 p-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">OCR verification</h1>
              <p className="text-sm text-gray-500">
                Match {matchId.slice(0, 8)} · Upload scoreboard screenshot, review extracted stats, then commit.
              </p>
            </div>
            <button onClick={() => router.push(`/matches/${matchId}`)} className="rounded-md border bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Back to match
            </button>
          </header>

          {error && <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          {successMsg && <div className="rounded-md bg-green-50 p-4 text-sm text-green-700">{successMsg}</div>}
          {loading && <p className="text-sm text-gray-500">Loading match...</p>}

          {match && (
            <>
              <section className="rounded-lg border bg-white p-4">
                <div className="grid grid-cols-3 items-center gap-4 text-center text-sm">
                  <div>
                    <p className="text-xs uppercase text-gray-500">Team A</p>
                    <p className="font-semibold text-gray-900">{match.team_a?.name ?? 'TBD'}</p>
                  </div>
                  <div className="text-gray-500">vs</div>
                  <div>
                    <p className="text-xs uppercase text-gray-500">Team B</p>
                    <p className="font-semibold text-gray-900">{match.team_b?.name ?? 'TBD'}</p>
                  </div>
                </div>
              </section>

              <section className="rounded-lg border bg-white p-4 space-y-4">
                <div className="flex flex-wrap items-end gap-4">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Scoreboard screenshot</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="block text-sm text-gray-700"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={parse}
                    disabled={!file || parsing}
                    className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {parsing ? 'Parsing...' : parseResult ? 'Re-parse' : 'Parse screenshot'}
                  </button>
                  {parseResult && (
                    <span className="text-xs text-gray-500">
                      Overall confidence: {(parseResult.overall_confidence * 100).toFixed(0)}%
                      {lowConf > 0 && <span className="ml-2 text-red-600 font-medium">{lowConf} low-confidence row(s)</span>}
                    </span>
                  )}
                </div>

                {previewUrl && (
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Preview</p>
                    <Image src={previewUrl} alt="Scoreboard preview" width={960} height={540} unoptimized className="max-h-64 w-auto rounded border object-contain" />
                  </div>
                )}

                {parseResult?.warnings && parseResult.warnings.length > 0 && (
                  <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-800">
                    <p className="font-medium mb-1">Warnings</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {parseResult.warnings.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-sm font-semibold text-gray-900">Extracted stats (editable)</h2>
                  <div className="flex items-center gap-3 text-sm">
                    <label className="flex items-center gap-1">
                      <span className="text-xs text-gray-500">Map</span>
                      <input
                        type="text"
                        maxLength={50}
                        value={mapName}
                        onChange={(e) => setMapName(e.target.value)}
                        className="w-32 rounded border px-2 py-1 text-sm"
                        required
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-xs text-gray-500">Team A map score</span>
                      <input type="number" min={0} max={99} value={teamAScore} onChange={(e) => setTeamAScore(Number(e.target.value) || 0)} className="w-16 rounded border px-2 py-1 text-sm" />
                    </label>
                    <span className="text-gray-400">:</span>
                    <label className="flex items-center gap-1">
                      <span className="text-xs text-gray-500">Team B map score</span>
                      <input type="number" min={0} max={99} value={teamBScore} onChange={(e) => setTeamBScore(Number(e.target.value) || 0)} className="w-16 rounded border px-2 py-1 text-sm" />
                    </label>
                  </div>
                </div>

                <OCRVerificationTable rows={rows} playerOptions={playerOptions} onChange={setRows} />

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={commit}
                    disabled={committing || rows.length === 0 || !mapName.trim()}
                    className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    {committing ? 'Committing...' : 'Confirm & commit stats'}
                  </button>
                  <p className="text-xs text-gray-500">Each commit saves stats for one map; the series completes once a team wins enough maps.</p>
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </ProtectedRoute>
  )
}