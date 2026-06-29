import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api'

const STAGES = ['applied', 'screen', 'interview', 'final', 'offer', 'rejected']
const STAGE_LABELS = {
  applied: 'Applied',
  screen: 'Screen',
  interview: 'Interview',
  final: 'Final',
  offer: 'Offer',
  rejected: 'Rejected',
}
const STAGE_COLOR = {
  applied: '#94a3b8',
  screen: '#0ea5e9',
  interview: '#f59e0b',
  final: '#8b5cf6',
  offer: '#10b981',
  rejected: '#f43f5e',
}

// ── NPS Widget ─────────────────────────────────────────────────────────────
function NpsWidget({ data }) {
  if (!data) return <div className="surface p-6 animate-pulse h-40" />
  const { nps, total, promoters, detractors, passives } = data
  if (total === 0)
    return (
      <div className="surface p-6">
        <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide mb-2">
          Employer NPS
        </p>
        <p className="text-sm text-[#9aa1ad]">
          No responses yet — NPS surveys are sent automatically after hiring decisions.
        </p>
      </div>
    )
  const npsColor = nps >= 50 ? 'text-emerald-600' : nps >= 0 ? 'text-amber-600' : 'text-rose-600'
  const bars = [
    {
      label: 'Promoters',
      count: promoters,
      pct: Math.round((promoters / total) * 100),
      color: 'bg-emerald-500',
    },
    {
      label: 'Passives',
      count: passives,
      pct: Math.round((passives / total) * 100),
      color: 'bg-amber-400',
    },
    {
      label: 'Detractors',
      count: detractors,
      pct: Math.round((detractors / total) * 100),
      color: 'bg-rose-500',
    },
  ]
  return (
    <div className="surface p-6">
      <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide mb-3">
        Employer NPS
      </p>
      <div className="flex items-end gap-4 mb-4">
        <p className={`text-5xl font-bold ${npsColor}`}>
          {nps > 0 ? '+' : ''}
          {nps}
        </p>
        <p className="text-sm text-[#9aa1ad] mb-1.5">
          {total} response{total !== 1 ? 's' : ''}
        </p>
      </div>
      <div className="space-y-2">
        {bars.map((b) => (
          <div key={b.label} className="flex items-center gap-2">
            <span className="text-xs text-[#6b7280] w-20">{b.label}</span>
            <div className="flex-1 bg-[#f0f1f4] rounded-full h-2">
              <div
                className={`${b.color} h-2 rounded-full transition-all`}
                style={{ width: `${b.pct}%` }}
              />
            </div>
            <span className="text-xs font-medium text-[#1b2333] w-8 text-right">{b.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── NPS Comments ───────────────────────────────────────────────────────────
function NpsComments({ responses }) {
  if (!responses?.length) return null
  const withComments = responses.filter((r) => r.comment?.trim())
  if (!withComments.length) return null
  return (
    <div className="surface p-6">
      <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide mb-3">
        Recent verbatim feedback
      </p>
      <div className="space-y-3">
        {withComments.slice(0, 5).map((r, i) => {
          const color =
            r.score >= 9
              ? 'border-emerald-400'
              : r.score >= 7
                ? 'border-amber-400'
                : 'border-rose-400'
          return (
            <div key={i} className={`border-l-4 ${color} pl-3`}>
              <p className="text-sm text-[#1b2333] italic">"{r.comment}"</p>
              <p className="text-xs text-[#9aa1ad] mt-0.5">
                Score {r.score} · {r.exit_stage || 'unknown stage'}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Drop-off Funnel ────────────────────────────────────────────────────────
function FunnelChart({ candidates }) {
  const counts = STAGES.reduce((acc, s) => ({ ...acc, [s]: 0 }), {})
  candidates.forEach((c) => {
    if (counts[c.stage] !== undefined) counts[c.stage]++
  })

  const activeStages = STAGES.filter((s) => s !== 'rejected')
  const max = Math.max(...activeStages.map((s) => counts[s]), 1)

  return (
    <div className="surface p-6">
      <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide mb-4">
        Pipeline funnel
      </p>
      <div className="space-y-2.5">
        {STAGES.map((stage) => {
          const count = counts[stage]
          const pct = Math.round((count / max) * 100)
          return (
            <div key={stage} className="flex items-center gap-3">
              <span className="text-xs font-medium text-[#6b7280] w-20 shrink-0">
                {STAGE_LABELS[stage]}
              </span>
              <div className="flex-1 bg-[#f0f1f4] rounded-full h-5 overflow-hidden">
                <div
                  className="h-full rounded-full flex items-center pl-2 transition-all"
                  style={{
                    width: `${Math.max(pct, count > 0 ? 5 : 0)}%`,
                    backgroundColor: STAGE_COLOR[stage],
                  }}
                >
                  {count > 0 && <span className="text-[10px] font-bold text-white">{count}</span>}
                </div>
              </div>
              <span className="text-xs font-semibold text-[#1b2333] w-4 text-right">{count}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── NPS Trend (monthly) ────────────────────────────────────────────────────
function NpsTrend({ trend }) {
  const months = (trend || []).filter((t) => t.nps != null)
  if (!months.length) return null
  // NPS ranges -100..+100; render bars from a centre baseline.
  return (
    <div className="surface p-6">
      <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide mb-4">
        NPS trend (last 6 months)
      </p>
      <div className="flex items-stretch gap-3 h-40">
        {months.map((t, i) => {
          const up = t.nps >= 0
          const mag = `${Math.min(Math.abs(t.nps), 100)}%` // % of the half-height
          const color = t.nps >= 50 ? 'bg-emerald-500' : t.nps >= 0 ? 'bg-amber-400' : 'bg-rose-500'
          const label = new Date(t.month + '-01').toLocaleDateString(undefined, { month: 'short' })
          return (
            <div key={i} className="flex-1 flex flex-col items-center">
              {/* upper half: positive bars grow up toward the baseline */}
              <div className="flex-1 w-full flex flex-col justify-end items-center">
                {up && (
                  <>
                    <span className="text-[11px] font-bold text-emerald-700 mb-0.5">+{t.nps}</span>
                    <div className={`w-6 rounded-t ${color}`} style={{ height: mag }} />
                  </>
                )}
              </div>
              <div className="w-full border-t border-dashed border-[#dfe3ea]" />
              {/* lower half: negative bars grow down from the baseline */}
              <div className="flex-1 w-full flex flex-col justify-start items-center">
                {!up && (
                  <>
                    <div className={`w-6 rounded-b ${color}`} style={{ height: mag }} />
                    <span className="text-[11px] font-bold text-rose-700 mt-0.5">{t.nps}</span>
                  </>
                )}
              </div>
              <span className="text-[10px] text-[#9aa1ad] mt-1">{label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Stats Row ──────────────────────────────────────────────────────────────
function StatCard({ label, value, sub }) {
  return (
    <div className="surface p-5">
      <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide mb-1">{label}</p>
      <p className="text-3xl font-bold text-[#1b2333]">{value}</p>
      {sub && <p className="text-xs text-[#9aa1ad] mt-0.5">{sub}</p>}
    </div>
  )
}

// ── Audit Log ─────────────────────────────────────────────────────────────
function AuditRow({ log }) {
  const [open, setOpen] = useState(false)
  const scoreClass =
    log.score >= 70
      ? 'bg-emerald-50 text-emerald-700'
      : log.score >= 40
        ? 'bg-amber-50 text-amber-700'
        : 'bg-rose-50 text-rose-700'
  return (
    <>
      <tr className="border-b border-[#f0f1f4] hover:bg-[#fafbfc] transition-colors">
        <td className="px-4 py-3">
          <p className="font-medium text-[#1b2333] truncate max-w-[120px]">
            {log.candidates?.name || '—'}
          </p>
          <p className="text-xs text-[#9aa1ad] capitalize">{log.candidates?.stage}</p>
        </td>
        <td className="px-4 py-3">
          <span className={`text-xs font-bold px-2 py-1 rounded-lg ${scoreClass}`}>
            {log.score}
          </span>
        </td>
        <td className="px-4 py-3 max-w-xs">
          <p className="text-xs text-[#6b7280] line-clamp-2">{log.reasoning}</p>
        </td>
        <td className="px-4 py-3">
          {log.jd_snapshot ? (
            <button onClick={() => setOpen((o) => !o)} className="text-xs accent-text font-medium">
              {open ? 'Hide' : 'View'}
            </button>
          ) : (
            <span className="text-xs text-[#9aa1ad]">—</span>
          )}
        </td>
        <td className="px-4 py-3 text-xs text-[#9aa1ad]">{log.model_version || '—'}</td>
        <td className="px-4 py-3 text-xs text-[#9aa1ad] whitespace-nowrap">
          {new Date(log.created_at).toLocaleString()}
        </td>
      </tr>
      {open && (
        <tr className="bg-[#fafbfc] border-b border-[#f0f1f4]">
          <td colSpan={6} className="px-4 py-3">
            <p className="text-[10px] font-semibold text-[#9aa1ad] uppercase tracking-wide mb-1">
              JD snapshot at time of scoring
            </p>
            <p className="text-xs text-[#6b7280] whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
              {log.jd_snapshot}
            </p>
          </td>
        </tr>
      )}
    </>
  )
}

function AuditLog({ logs, search, setSearch }) {
  const filtered = logs.filter((l) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (l.candidates?.name || '').toLowerCase().includes(q) || String(l.score).includes(q)
  })
  return (
    <div className="surface overflow-hidden">
      <div className="px-5 py-4 border-b border-[#e7e9ee] flex items-center justify-between gap-3">
        <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide">
          AI scoring audit log
        </p>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or score…"
          className="field px-3 py-1.5 text-xs w-48"
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#e7e9ee] bg-[#fafbfc]">
              {['Candidate', 'Score', 'Reasoning', 'JD snapshot', 'Model', 'Scored at'].map((h) => (
                <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-[#9aa1ad]">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-sm text-[#9aa1ad]">
                  No audit records yet — run AI screening to see results here.
                </td>
              </tr>
            )}
            {filtered.map((l, i) => (
              <AuditRow key={i} log={l} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Fairness Report ────────────────────────────────────────────────────────
function FairnessReport({ candidates, logs, jobId }) {
  const [downloading, setDownloading] = useState(false)
  async function downloadPdf() {
    setDownloading(true)
    try {
      const base = import.meta.env.VITE_API_URL || ''
      const res = await fetch(`${base}/api/reports/${jobId}/fairness.pdf`, {
        credentials: 'include',
      })
      if (!res.ok) throw new Error('Could not generate report')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `fairness-report-${jobId.slice(0, 8)}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      alert(err.message)
    } finally {
      setDownloading(false)
    }
  }
  const staged = STAGES.map((s) => ({
    stage: STAGE_LABELS[s],
    count: candidates.filter((c) => c.stage === s).length,
  }))
  const avgScore = logs.length
    ? Math.round(logs.reduce((a, l) => a + l.score, 0) / logs.length)
    : null
  const scoreGroups = [
    { label: 'Strong (70–100)', count: logs.filter((l) => l.score >= 70).length },
    { label: 'Moderate (40–69)', count: logs.filter((l) => l.score >= 40 && l.score < 70).length },
    { label: 'Weak (<40)', count: logs.filter((l) => l.score < 40).length },
  ]
  return (
    <div className="surface p-6">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs font-semibold text-[#9aa1ad] uppercase tracking-wide">
          Quarterly fairness report
        </p>
        <button
          onClick={downloadPdf}
          disabled={downloading}
          className="btn-secondary text-xs px-3 py-1.5 disabled:opacity-50"
        >
          {downloading ? 'Generating…' : '⬇ Download PDF'}
        </button>
      </div>
      <div id="fairness-report" className="space-y-4">
        <div>
          <p className="text-xs font-medium text-[#6b7280] mb-2">Stage distribution</p>
          <div className="grid grid-cols-3 gap-2">
            {staged.map(({ stage, count }) => (
              <div key={stage} className="bg-[#f6f7f9] rounded-lg p-2 text-center">
                <p className="text-base font-bold text-[#1b2333]">{count}</p>
                <p className="text-[10px] text-[#9aa1ad]">{stage}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-medium text-[#6b7280] mb-2">
            AI score distribution {avgScore != null ? `· avg ${avgScore}` : ''}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {scoreGroups.map(({ label, count }) => (
              <div key={label} className="bg-[#f6f7f9] rounded-lg p-2 text-center">
                <p className="text-base font-bold text-[#1b2333]">{count}</p>
                <p className="text-[10px] text-[#9aa1ad]">{label}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
          <p className="text-xs font-semibold text-amber-800 mb-0.5">Bias flag guidance</p>
          <p className="text-xs text-amber-700">
            Criterio doesn't collect demographic data. If you notice score clustering by name or
            background, review the reasoning column above and adjust the job description for
            neutrality.
          </p>
        </div>
      </div>
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────────────────────
export default function InsightsPage() {
  const { jobId } = useParams()
  const nav = useNavigate()
  const [candidates, setCandidates] = useState([])
  const [logs, setLogs] = useState([])
  const [npsScore, setNpsScore] = useState(null)
  const [npsResponses, setNpsResponses] = useState([])
  const [npsTrend, setNpsTrend] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')

  useEffect(() => {
    // allSettled so one failing call doesn't blank the whole dashboard
    Promise.allSettled([
      api.get(`/api/candidates/${jobId}`).then(setCandidates),
      api.get(`/api/audit/${jobId}`).then(setLogs),
      api.get('/api/nps/score').then(setNpsScore),
      api.get('/api/nps/responses').then(setNpsResponses),
      api.get('/api/nps/trend').then(setNpsTrend),
    ]).finally(() => setLoading(false))
  }, [jobId])

  // Stats
  const total = candidates.length
  const offered = candidates.filter((c) => c.stage === 'offer').length
  const avgDaysToOffer = (() => {
    const o = candidates.filter((c) => c.stage === 'offer' && c.created_at)
    if (!o.length) return null
    const avg =
      o.reduce((a, c) => a + (Date.now() - new Date(c.created_at)) / 86400000, 0) / o.length
    return Math.round(avg)
  })()
  const ghostCount = candidates.filter((c) => {
    if (['offer', 'rejected'].includes(c.stage)) return false
    const ref = c.last_contact || c.created_at
    return ref && (Date.now() - new Date(ref)) / 86400000 > 7
  }).length

  return (
    <div className="min-h-screen">
      <nav className="nav-bar sticky top-0 z-20 px-6 py-3 flex items-center gap-3">
        <button
          onClick={() => nav('/jobs')}
          className="text-sm font-medium text-[#6b7280] hover:text-[#1b2333]"
        >
          ← Jobs
        </button>
        <span className="text-[#c2c7d0]">/</span>
        <span className="text-sm font-semibold text-[#1b2333]">Insights</span>
      </nav>

      {loading ? (
        <div className="flex items-center justify-center h-64 text-sm text-[#9aa1ad]">Loading…</div>
      ) : (
        <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
          <h1 className="display text-3xl text-[#1b2333]">Hiring insights</h1>

          {/* Stat row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Total applicants" value={total} />
            <StatCard label="Offers made" value={offered} />
            <StatCard
              label="Avg. time to offer"
              value={avgDaysToOffer != null ? `${avgDaysToOffer}d` : '—'}
              sub="calendar days"
            />
            <StatCard label="Ghosted candidates" value={ghostCount} sub="7d+ no contact" />
          </div>

          {/* Funnel + NPS side by side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FunnelChart candidates={candidates} />
            <NpsWidget data={npsScore} />
          </div>

          {/* NPS trend chart */}
          <NpsTrend trend={npsTrend} />

          {/* NPS verbatim comments */}
          <NpsComments responses={npsResponses} />

          {/* Audit log */}
          <AuditLog logs={logs} search={search} setSearch={setSearch} />

          {/* Fairness report */}
          <FairnessReport candidates={candidates} logs={logs} jobId={jobId} />
        </div>
      )}
    </div>
  )
}
