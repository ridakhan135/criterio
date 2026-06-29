import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api'

function ScoreBadge({ score }) {
  if (score == null) return <span className="text-xs text-[#9aa1ad] w-9 text-center">—</span>
  const color =
    score >= 70
      ? 'bg-emerald-50 text-emerald-700'
      : score >= 40
        ? 'bg-amber-50 text-amber-700'
        : 'bg-rose-50 text-rose-700'
  return <span className={`text-sm font-semibold px-2 py-1 rounded-lg ${color}`}>{score}</span>
}

function MatchBadge({ pct }) {
  if (pct == null) return null
  const color =
    pct >= 70
      ? 'bg-blue-50 text-blue-700'
      : pct >= 45
        ? 'bg-slate-100 text-slate-600'
        : 'bg-slate-50 text-slate-400'
  return (
    <span
      title="Semantic CV↔JD similarity (embeddings)"
      className={`text-xs font-semibold px-2 py-1 rounded-lg shrink-0 ${color}`}
    >
      {pct}% match
    </span>
  )
}

function CandidateRow({ candidate, rank, matchPct }) {
  const [open, setOpen] = useState(false)
  const [audit, setAudit] = useState(null)
  async function toggle() {
    setOpen((o) => !o)
    if (!audit) {
      try {
        setAudit(await api.get(`/api/screen/${candidate.id}/audit`))
      } catch {
        setAudit([])
      }
    }
  }
  const latest = audit && audit[0]
  return (
    <div className="surface card-hover overflow-hidden">
      <div className="flex items-center gap-4 px-4 py-3">
        <span className="text-sm font-semibold text-[#9aa1ad] w-5 text-center">{rank}</span>
        <ScoreBadge score={candidate.ai_score} />
        <div className="flex-1 min-w-0">
          <p className="font-medium text-[#1b2333] truncate">{candidate.name}</p>
          <p className="text-xs text-[#9aa1ad] truncate">{candidate.email}</p>
        </div>
        <MatchBadge pct={matchPct} />
        <span className="text-xs text-[#6b7280] capitalize hidden sm:inline">
          {candidate.stage}
        </span>
        <button onClick={toggle} className="text-sm accent-text font-medium shrink-0">
          {open ? 'Hide' : 'Why?'}
        </button>
      </div>
      {open && (
        <div className="px-4 pb-4 border-t border-[#e7e9ee] pt-3">
          {audit === null ? (
            <p className="text-sm text-[#9aa1ad]">Loading…</p>
          ) : latest ? (
            <p className="text-sm text-[#1b2333] leading-relaxed">{latest.reasoning}</p>
          ) : (
            <p className="text-sm text-[#9aa1ad]">No AI reasoning yet — run screening first.</p>
          )}
        </div>
      )}
    </div>
  )
}

export default function ShortlistPage() {
  const { jobId } = useParams()
  const nav = useNavigate()
  const [candidates, setCandidates] = useState([])
  const [matches, setMatches] = useState({}) // candidate_id -> match_pct
  const [loading, setLoading] = useState(true)
  const [screening, setScreening] = useState(false)
  const [msg, setMsg] = useState('')

  function load() {
    return api.get(`/api/candidates/${jobId}`).then(setCandidates)
  }
  // Best-effort: semantic match % (no-op until the pgvector migration + backfill are done)
  function loadMatches() {
    return api
      .get(`/api/match/job/${jobId}`)
      .then((rows) =>
        setMatches(Object.fromEntries(rows.map((r) => [r.candidate_id, r.match_pct])))
      )
      .catch(() => {})
  }
  useEffect(() => {
    load().finally(() => setLoading(false))
    loadMatches()
  }, [jobId])

  async function runScreening() {
    setScreening(true)
    setMsg('')
    try {
      const res = await api.post(`/api/screen/${jobId}`, {})
      setMsg(`Screened ${res.screened} candidate(s).`)
      await load()
    } catch (err) {
      setMsg(`Error: ${err.message}`)
    } finally {
      setScreening(false)
    }
  }

  const ranked = [...candidates].sort((a, b) => {
    if (a.ai_score == null && b.ai_score == null) return 0
    if (a.ai_score == null) return 1
    if (b.ai_score == null) return -1
    return b.ai_score - a.ai_score
  })

  return (
    <div className="min-h-screen">
      <nav className="sticky top-0 z-20 nav-bar px-6 py-3 flex items-center gap-3">
        <button
          onClick={() => nav('/jobs')}
          className="text-sm font-medium text-[#6b7280] hover:text-[#1b2333]"
        >
          ← Jobs
        </button>
        <span className="text-[#c2c7d0]">/</span>
        <span className="text-sm font-semibold text-[#1b2333]">Shortlist</span>
        <button
          onClick={() => nav(`/jobs/${jobId}/pipeline`)}
          className="ml-auto btn-secondary text-sm px-3 py-1.5"
        >
          Pipeline view →
        </button>
      </nav>

      <div className="max-w-3xl mx-auto px-6 py-10">
        <div className="flex items-end justify-between mb-8 gap-4 flex-wrap">
          <div>
            <h1 className="display text-3xl text-[#1b2333]">AI-ranked shortlist</h1>
            <p className="text-base text-[#6b7280] mt-1.5">
              Scored against the job description — highest first.
            </p>
          </div>
          <button
            onClick={runScreening}
            disabled={screening}
            className="btn-primary px-4 py-2.5 text-sm disabled:opacity-50"
          >
            {screening ? 'Screening…' : '✨ Run AI screening'}
          </button>
        </div>
        {msg && (
          <p className="text-sm text-[#1b2333] bg-[#eef1ff] rounded-lg px-3 py-2 mb-4">{msg}</p>
        )}
        {loading ? (
          <p className="text-sm text-[#6b7280]">Loading…</p>
        ) : (
          <div className="space-y-2.5">
            {ranked.map((c, i) => (
              <CandidateRow key={c.id} candidate={c} rank={i + 1} matchPct={matches[c.id]} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
