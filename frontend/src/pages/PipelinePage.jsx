import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  DndContext,
  useDraggable,
  useDroppable,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from '@dnd-kit/core'
import { api } from '../api'
import {
  IconArrowLeft,
  IconArrowRight,
  IconCalendar,
  IconChart,
  IconSparkles,
  IconDoc,
  IconAlert,
  IconClose,
  IconMail,
  IconClock,
  IconSearch,
  IconUsers,
  IconCheck,
  IconSpinner,
  IconInbox,
} from '../components/Icons'
import Avatar from '../components/Avatar'
import ScoreRing from '../components/ScoreRing'
import { toast } from '../components/Toast'

const Spin = () => <IconSpinner className="w-4 h-4 animate-spin" />
const mlHex = (band) =>
  band === 'high'
    ? '#10b981'
    : band === 'medium'
      ? '#f59e0b'
      : band === 'low'
        ? '#f43f5e'
        : '#94a3b8'
const scoreHex = (s) => (s >= 70 ? '#10b981' : s >= 40 ? '#f59e0b' : '#f43f5e')

const STAGES = ['applied', 'screen', 'interview', 'final', 'offer', 'rejected']
const STAGE_LABELS = {
  applied: 'Applied',
  screen: 'Phone Screen',
  interview: 'Interview',
  final: 'Final Round',
  offer: 'Offer',
  rejected: 'Rejected',
}
const STAGE_HEX = {
  applied: '#64748b',
  screen: '#2563eb',
  interview: '#f97316',
  final: '#8b5cf6',
  offer: '#10b981',
  rejected: '#f43f5e',
}
const STAGE_DOT = {
  applied: 'bg-slate-400',
  screen: 'bg-blue-500',
  interview: 'bg-orange-500',
  final: 'bg-violet-500',
  offer: 'bg-emerald-500',
  rejected: 'bg-rose-500',
}
const STAGE_TAG = {
  applied: 'bg-slate-100 text-slate-600',
  screen: 'bg-blue-50 text-blue-700',
  interview: 'bg-orange-50 text-orange-700',
  final: 'bg-violet-50 text-violet-700',
  offer: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-rose-50 text-rose-700',
}
const EMAIL_TAG = {
  rejection: 'bg-rose-50 text-rose-700',
  nudge: 'bg-amber-50 text-amber-700',
  update: 'bg-blue-50 text-blue-700',
  confirmation: 'bg-emerald-50 text-emerald-700',
}
const FIT_TAG = {
  strong: 'bg-emerald-50 text-emerald-700',
  partial: 'bg-amber-50 text-amber-700',
  weak: 'bg-rose-50 text-rose-700',
}

function daysSince(d) {
  if (!d) return null
  return Math.floor((Date.now() - new Date(d).getTime()) / 86400000)
}
function scoreClass(s) {
  return s >= 70
    ? 'bg-emerald-50 text-emerald-700'
    : s >= 40
      ? 'bg-amber-50 text-amber-700'
      : 'bg-rose-50 text-rose-700'
}

const EMAIL_TYPES = [
  { value: 'update', label: 'Update' },
  { value: 'rejection', label: 'Rejection' },
  { value: 'nudge', label: 'Nudge / follow-up' },
  { value: 'confirmation', label: 'Confirmation' },
]

function EmailComposer({ candidate }) {
  const [mode, setMode] = useState('auto')
  const [type, setType] = useState(candidate.stage === 'rejected' ? 'rejection' : 'update')
  const [note, setNote] = useState('')
  const [draft, setDraft] = useState('')
  const [drafting, setDrafting] = useState(false)
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState('')

  async function generate() {
    setDrafting(true)
    setStatus('')
    try {
      setDraft(
        (await api.post('/api/emails/draft', { candidate_id: candidate.id, mode, type, note }))
          .draft
      )
    } catch (err) {
      toast.error(`Draft failed: ${err.message}`)
    } finally {
      setDrafting(false)
    }
  }
  async function send() {
    setSending(true)
    try {
      const res = await api.post('/api/emails/send', {
        candidate_id: candidate.id,
        body: draft,
        type,
      })
      toast.success(res.sent ? 'Email sent & logged' : 'Logged (email provider not configured)')
      setDraft('')
      setNote('')
    } catch (err) {
      toast.error(`Send failed: ${err.message}`)
    } finally {
      setSending(false)
    }
  }

  const tab = (val, label) => (
    <button
      onClick={() => setMode(val)}
      className={`text-xs px-3 py-1.5 rounded-full font-medium cursor-pointer transition-colors ${
        mode === val ? 'bg-[#2563eb] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="px-5 py-4 border-b border-[#e2e8f0]">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2.5">
        Email candidate
      </p>
      <div className="flex gap-2 mb-2.5">
        {tab('auto', 'Auto draft')}
        {tab('guided', 'Rewrite my note')}
      </div>
      <label className="block">
        <span className="text-xs font-medium text-slate-500">Email type</span>
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="field w-full px-3 py-2 text-sm cursor-pointer mt-1 mb-2.5"
        >
          {EMAIL_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <textarea
        rows={mode === 'guided' ? 3 : 2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={
          mode === 'guided'
            ? 'Write a rough note — AI will polish it…'
            : 'Optional context for the AI (e.g. reason for rejection)…'
        }
        className="field w-full px-3 py-2 text-sm resize-none mb-2.5"
      />
      <button
        onClick={generate}
        disabled={drafting || (mode === 'guided' && !note.trim())}
        className="btn-secondary w-full flex items-center justify-center gap-2 text-sm py-2 disabled:opacity-50"
      >
        {drafting ? (
          <>
            <Spin /> Drafting…
          </>
        ) : (
          <>
            <IconSparkles className="w-4 h-4 text-[#f97316]" /> Generate draft
          </>
        )}
      </button>
      {draft && (
        <>
          <textarea
            rows={7}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="field w-full px-3 py-2 text-sm resize-none my-2.5"
          />
          <button
            onClick={send}
            disabled={sending}
            className="btn-primary w-full inline-flex items-center justify-center gap-2 text-sm py-2 disabled:opacity-50"
          >
            {sending ? (
              <>
                <Spin /> Sending…
              </>
            ) : (
              'Approve & send'
            )}
          </button>
        </>
      )}
      {status && <p className="text-xs text-slate-500 mt-2">{status}</p>}
    </div>
  )
}

function AISummary({ candidateId }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function run() {
    setLoading(true)
    setError('')
    try {
      setData(await api.get(`/api/ai/summary/${candidateId}`))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="px-5 py-4 border-b border-[#e2e8f0]">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2.5">
        AI insight
      </p>
      {!data && (
        <button
          onClick={run}
          disabled={loading}
          className="btn-secondary inline-flex items-center gap-2 text-sm px-3 py-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Spin /> Summarising CV…
            </>
          ) : (
            <>
              <IconSparkles className="w-4 h-4 text-[#f97316]" /> Summarise CV vs job
            </>
          )}
        </button>
      )}
      {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mt-2">{error}</p>}
      {data && (
        <div className="space-y-3">
          <p className="text-sm text-[#1e293b] leading-relaxed">{data.summary}</p>
          {data.strengths?.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-emerald-700 mb-1">Strengths</p>
              <ul className="space-y-1">
                {data.strengths.map((s, i) => (
                  <li key={i} className="flex gap-1.5 text-sm text-slate-700">
                    <IconCheck className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {data.gaps?.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-rose-700 mb-1">Gaps</p>
              <ul className="space-y-1">
                {data.gaps.map((g, i) => (
                  <li key={i} className="flex gap-1.5 text-sm text-slate-700">
                    <IconAlert className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                    {g}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            onClick={run}
            disabled={loading}
            className="text-xs font-medium text-slate-400 hover:text-[#2563eb] cursor-pointer"
          >
            {loading ? 'Regenerating…' : 'Regenerate'}
          </button>
        </div>
      )}
    </div>
  )
}

function EmailTimeline({ candidateId }) {
  const [emails, setEmails] = useState(null)
  useEffect(() => {
    api
      .get(`/api/emails/${candidateId}`)
      .then(setEmails)
      .catch(() => setEmails([]))
  }, [candidateId])

  return (
    <div className="px-5 py-4 border-b border-[#e2e8f0]">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2.5">
        Email history
      </p>
      {emails === null && (
        <p className="flex items-center gap-2 text-sm text-slate-400">
          <Spin /> Loading…
        </p>
      )}
      {emails?.length === 0 && (
        <div className="flex flex-col items-center gap-1.5 py-5 text-slate-300">
          <IconMail className="w-6 h-6" />
          <p className="text-xs">No emails sent yet</p>
        </div>
      )}
      <div className="space-y-2">
        {emails?.map((e) => (
          <div key={e.id} className="border border-[#e2e8f0] rounded-lg p-3 bg-[#f8fafc]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span
                className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${EMAIL_TAG[e.type] || 'bg-slate-100 text-slate-600'}`}
              >
                {e.type}
              </span>
              <span className="text-xs text-slate-400">{new Date(e.sent_at).toLocaleString()}</span>
            </div>
            <p className="text-sm font-medium text-[#1e293b]">{e.subject}</p>
            <p className="text-sm text-slate-600 whitespace-pre-wrap mt-0.5 leading-relaxed">
              {e.body}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

function SimilarCandidates({ candidateId }) {
  const [list, setList] = useState(null)
  useEffect(() => {
    api
      .get(`/api/match/similar/${candidateId}?limit=4`)
      .then(setList)
      .catch(() => setList([]))
  }, [candidateId])
  if (list === null) return null
  return (
    <div className="px-5 py-4 border-b border-[#e2e8f0]">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">
        Similar candidates
      </p>
      <p className="text-xs text-slate-400 mb-2.5">
        By CV similarity — across all your jobs (talent pool).
      </p>
      {list.length === 0 && <p className="text-sm text-slate-400">No similar candidates yet.</p>}
      <div className="space-y-1.5">
        {list.map((s) => (
          <div key={s.candidate_id} className="flex items-center gap-2 text-sm">
            <Avatar name={s.name} size={24} />
            <span className="font-medium text-[#1e293b] truncate">{s.name}</span>
            {s.likely_duplicate && (
              <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-rose-50 text-rose-700">
                Likely duplicate
              </span>
            )}
            <span className="ml-auto text-xs font-semibold px-1.5 py-0.5 rounded bg-violet-50 text-violet-700">
              {s.match_pct}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CandidateDrawer({ candidate, matchPct, parsed, gap, onScoreChange, onClose }) {
  const [notes, setNotes] = useState([])
  const [body, setBody] = useState('')
  const [isFeedback, setIsFeedback] = useState(false)
  const [saving, setSaving] = useState(false)
  const [cvLoading, setCvLoading] = useState(false)
  const [ml, setMl] = useState(null)
  const [ov, setOv] = useState(false)
  const [ovScore, setOvScore] = useState('')
  const [ovNote, setOvNote] = useState('')
  const [ovSaving, setOvSaving] = useState(false)
  const days = daysSince(candidate.created_at)

  async function saveOverride() {
    const n = Number(ovScore)
    if (!Number.isInteger(n) || n < 0 || n > 100 || !ovNote.trim()) return
    setOvSaving(true)
    try {
      await api.patch(`/api/candidates/${candidate.id}/score`, { score: n, note: ovNote })
      onScoreChange?.(candidate.id, n)
      toast.success(`AI score overridden to ${n}`)
      setOv(false)
      setOvNote('')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setOvSaving(false)
    }
  }

  useEffect(() => {
    api
      .get(`/api/candidates/${candidate.id}/notes`)
      .then(setNotes)
      .catch(() => {})
  }, [candidate.id])
  useEffect(() => {
    api
      .get(`/api/ml/predict/${candidate.id}`)
      .then(setMl)
      .catch(() => setMl(null))
  }, [candidate.id])
  const mlColor = ml
    ? ml.band === 'high'
      ? 'text-emerald-700'
      : ml.band === 'medium'
        ? 'text-amber-700'
        : 'text-rose-700'
    : 'text-[#1e293b]'

  async function addNote(e) {
    e.preventDefault()
    if (!body.trim()) return
    setSaving(true)
    try {
      const n = await api.post(`/api/candidates/${candidate.id}/notes`, {
        body,
        is_feedback: isFeedback,
      })
      setNotes((p) => [...p, n])
      setBody('')
    } finally {
      setSaving(false)
    }
  }
  async function viewResume() {
    setCvLoading(true)
    try {
      const { url } = await api.get(`/api/candidate/${candidate.id}/cv`)
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setCvLoading(false)
    }
  }

  const Fact = ({ label, value }) => (
    <div>
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{label}</p>
      <p className="text-sm font-medium text-[#1e293b] mt-0.5">{value}</p>
    </div>
  )

  return (
    <div className="fixed inset-0 z-40 flex">
      <div className="flex-1 bg-[#1e293b]/30 animate-overlay" onClick={onClose} />
      <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#e2e8f0] shadow-2xl animate-drawer">
        <div
          className="px-5 py-4 border-b border-[#e2e8f0] flex items-start justify-between"
          style={{ background: `${STAGE_HEX[candidate.stage]}14` }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={candidate.name} size={44} />
            <div className="min-w-0">
              <span
                className="text-[11px] font-semibold uppercase tracking-wide"
                style={{ color: STAGE_HEX[candidate.stage] }}
              >
                {STAGE_LABELS[candidate.stage]}
              </span>
              <p className="text-lg font-semibold text-[#1e293b] leading-tight truncate">
                {candidate.name}
              </p>
              <a href={`mailto:${candidate.email}`} className="text-sm accent-text">
                {candidate.email}
              </a>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#1e293b] hover:bg-white/60 cursor-pointer transition-colors shrink-0"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="px-5 py-4 border-b border-[#e2e8f0]">
            {/* Primary: AI score + hire likelihood as gauges */}
            <div className="flex items-center justify-between gap-3 mb-3">
              <ScoreRing
                value={candidate.ai_score}
                label="AI score"
                sub={
                  candidate.ai_score != null
                    ? candidate.ai_score >= 70
                      ? 'Strong'
                      : candidate.ai_score >= 40
                        ? 'Partial'
                        : 'Weak'
                    : 'Not scored'
                }
                color={candidate.ai_score != null ? scoreHex(candidate.ai_score) : '#94a3b8'}
              />
              <ScoreRing
                value={ml ? ml.percent : null}
                label="Hire likelihood"
                sub={ml ? ml.band : '—'}
                color={mlHex(ml?.band)}
              />
            </div>
            {!ov && (
              <button
                onClick={() => {
                  setOv(true)
                  setOvScore(candidate.ai_score ?? '')
                }}
                className="text-xs font-medium text-slate-400 hover:text-[#2563eb] cursor-pointer mb-3"
              >
                Override AI score
              </button>
            )}
            {ov && (
              <div className="mb-4 p-3 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] space-y-2">
                <p className="text-xs font-semibold text-[#1e293b]">
                  Override AI score{' '}
                  <span className="font-normal text-slate-400">· logged to the audit trail</span>
                </p>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={ovScore}
                    onChange={(e) => setOvScore(e.target.value)}
                    placeholder="0–100"
                    className="field w-24 px-3 py-2 text-sm"
                  />
                  <input
                    value={ovNote}
                    onChange={(e) => setOvNote(e.target.value)}
                    placeholder="Reason (required)…"
                    className="field flex-1 px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={saveOverride}
                    disabled={ovSaving || !ovNote.trim() || ovScore === ''}
                    className="btn-primary inline-flex items-center gap-2 text-sm px-3 py-1.5 disabled:opacity-50"
                  >
                    {ovSaving ? (
                      <>
                        <Spin /> Saving…
                      </>
                    ) : (
                      'Save override'
                    )}
                  </button>
                  <button
                    onClick={() => {
                      setOv(false)
                      setOvNote('')
                    }}
                    className="btn-secondary text-sm px-3 py-1.5"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {/* Secondary details (JD match demoted) */}
            <div className="grid grid-cols-3 gap-3">
              <Fact label="JD match" value={matchPct != null ? `${matchPct}%` : '—'} />
              <Fact label="Stage" value={STAGE_LABELS[candidate.stage]} />
              <Fact label="Applied" value={days != null ? `${days}d ago` : '—'} />
              <Fact
                label="Last contact"
                value={
                  candidate.last_contact
                    ? new Date(candidate.last_contact).toLocaleDateString()
                    : '—'
                }
              />
            </div>
          </div>
          {parsed &&
            (parsed.skills?.length > 0 || parsed.years_experience != null || parsed.seniority) && (
              <div className="px-5 py-4 border-b border-[#e2e8f0]">
                <div className="flex items-center justify-between mb-2.5">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                    Skills & experience{' '}
                    <span className="text-slate-300 normal-case font-normal">· parsed from CV</span>
                  </p>
                  {gap && gap.overlap_pct != null && (
                    <span
                      className={`text-xs font-semibold px-1.5 py-0.5 rounded ${gap.overlap_pct >= 66 ? 'bg-emerald-50 text-emerald-700' : gap.overlap_pct >= 33 ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'}`}
                    >
                      {gap.overlap_pct}% JD match
                    </span>
                  )}
                </div>
                {(parsed.years_experience != null || parsed.seniority) && (
                  <p className="text-sm text-[#1e293b] mb-2.5">
                    {parsed.seniority && <span className="font-medium">{parsed.seniority}</span>}
                    {parsed.seniority && parsed.years_experience != null && ' · '}
                    {parsed.years_experience != null &&
                      `${parsed.years_experience}+ yrs experience`}
                  </p>
                )}
                {gap && (gap.matched?.length > 0 || gap.missing?.length > 0) ? (
                  <div className="space-y-2">
                    {gap.matched?.length > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold text-emerald-700 mb-1">
                          Matches JD ({gap.matched.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {gap.matched.map((s) => (
                            <span
                              key={s}
                              className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {gap.missing?.length > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold text-rose-700 mb-1">
                          Missing from JD ({gap.missing.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {gap.missing.map((s) => (
                            <span
                              key={s}
                              className="text-xs font-medium px-2 py-0.5 rounded-full bg-rose-50 text-rose-700"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {parsed.skills.map((s) => (
                      <span
                        key={s}
                        className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          <AISummary candidateId={candidate.id} />
          <div className="px-5 py-4 border-b border-[#e2e8f0]">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2.5">
              Resume
            </p>
            <button
              onClick={viewResume}
              disabled={cvLoading}
              className="btn-secondary inline-flex items-center gap-2 text-sm px-3 py-2 disabled:opacity-50"
            >
              {cvLoading ? (
                <>
                  <Spin /> Opening…
                </>
              ) : (
                <>
                  <IconDoc className="w-4 h-4 text-[#2563eb]" /> View resume (PDF)
                </>
              )}
            </button>
          </div>
          {candidate.cover_note && (
            <div className="px-5 py-4 border-b border-[#e2e8f0]">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">
                Cover note
              </p>
              <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                {candidate.cover_note}
              </p>
            </div>
          )}
          <EmailComposer candidate={candidate} />
          <EmailTimeline candidateId={candidate.id} />
          <SimilarCandidates candidateId={candidate.id} />
          <div className="px-5 py-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">
              Notes & feedback
            </p>
            <p className="text-xs text-slate-400 mb-2.5">
              Notes are recruiter-only. Mark an entry as{' '}
              <span className="font-medium text-emerald-700">Feedback</span> to let the AI use it
              when drafting emails.
            </p>
            <div className="space-y-2">
              {notes.length === 0 && <p className="text-sm text-slate-400">No notes yet.</p>}
              {notes.map((n) => (
                <div
                  key={n.id}
                  className={`border rounded-lg p-3 ${n.is_feedback ? 'bg-emerald-50 border-emerald-200' : 'bg-[#f8fafc] border-[#e2e8f0]'}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${
                        n.is_feedback
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {n.is_feedback ? 'Feedback · used by AI' : 'Recruiter-only'}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-[#1e293b] whitespace-pre-wrap">{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
        <form onSubmit={addNote} className="px-5 py-4 border-t border-[#e2e8f0] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {isFeedback ? 'Feedback — used by AI for emails' : 'Note — recruiter-only'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isFeedback}
              onClick={() => setIsFeedback((f) => !f)}
              className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${isFeedback ? 'bg-emerald-500' : 'bg-slate-300'}`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${isFeedback ? 'translate-x-4' : ''}`}
              />
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                isFeedback ? 'Add feedback for AI emails…' : 'Add a recruiter-only note…'
              }
              className="field flex-1 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={saving || !body.trim()}
              className="btn-primary px-4 py-2 text-sm disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function CompareModal({ candidates, onClose }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .post('/api/ai/compare', { candidate_ids: candidates.map((c) => c.id) })
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#1e293b]/40 animate-overlay" onClick={onClose} />
      <div className="relative surface w-full max-w-3xl max-h-[88vh] flex flex-col animate-pop">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e2e8f0]">
          <h2 className="text-lg font-semibold text-[#1e293b] flex items-center gap-2">
            <IconUsers className="w-5 h-5 text-[#2563eb]" /> AI compare · {candidates.length}{' '}
            candidates
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#1e293b] hover:bg-slate-100 cursor-pointer"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading && (
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <Spin /> Analysing CVs against the job…
            </p>
          )}
          {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
          {data && (
            <>
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-5">
                <p className="text-xs font-semibold text-[#2563eb] uppercase tracking-wide mb-1">
                  Verdict
                </p>
                <p className="text-sm text-[#1e293b] leading-relaxed">{data.verdict}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.candidates?.map((c, i) => (
                  <div key={i} className="border border-[#e2e8f0] rounded-xl p-4">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar name={c.name} size={26} />
                        <p className="font-semibold text-sm text-[#1e293b] truncate">{c.name}</p>
                      </div>
                      {c.fit && (
                        <span
                          className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded shrink-0 ${FIT_TAG[c.fit] || 'bg-slate-100 text-slate-600'}`}
                        >
                          {c.fit}
                        </span>
                      )}
                    </div>
                    {c.strengths?.length > 0 && (
                      <>
                        <p className="text-xs font-semibold text-emerald-700 mb-1">Strengths</p>
                        <ul className="space-y-1 mb-3">
                          {c.strengths.map((s, j) => (
                            <li key={j} className="flex gap-1.5 text-sm text-slate-700">
                              <IconCheck className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                              {s}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {c.gaps?.length > 0 && (
                      <>
                        <p className="text-xs font-semibold text-rose-700 mb-1">Gaps</p>
                        <ul className="space-y-1">
                          {c.gaps.map((g, j) => (
                            <li key={j} className="flex gap-1.5 text-sm text-slate-700">
                              <IconAlert className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                              {g}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function CandidateCard({
  candidate,
  relevance,
  onStageChange,
  onClick,
  isGhost,
  selected,
  onToggleSelect,
}) {
  const days = daysSince(candidate.created_at)
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: candidate.id,
  })
  const style = {
    borderLeft: `3px solid ${STAGE_HEX[candidate.stage]}`,
    ...(transform
      ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 50 }
      : {}),
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className={`bg-white border rounded-xl p-3 cursor-grab active:cursor-grabbing transition-all ${
        selected
          ? 'border-[#2563eb] ring-2 ring-[#2563eb]/30'
          : isGhost
            ? 'border-rose-300 ring-1 ring-rose-200'
            : 'border-[#e2e8f0] hover:border-[#cbd5e1] hover:shadow-md'
      } ${isDragging ? 'opacity-70 shadow-lg' : 'shadow-[0_1px_2px_rgba(16,24,40,0.05)]'}`}
    >
      {isGhost && (
        <p className="flex items-center gap-1 text-[10px] font-semibold text-rose-600 mb-1.5">
          <IconAlert className="w-3 h-3" /> Needs attention · 7d+
        </p>
      )}
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <Avatar name={candidate.name} size={28} />
          <p className="font-medium text-sm text-[#1e293b] leading-tight truncate">
            {candidate.name}
          </p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onToggleSelect(candidate.id)
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Select to compare"
          className={`shrink-0 w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors ${
            selected
              ? 'bg-[#2563eb] border-[#2563eb] text-white'
              : 'border-slate-300 hover:border-[#2563eb]'
          }`}
        >
          {selected && <IconCheck className="w-3 h-3" />}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
        {candidate.ai_score != null ? (
          <span
            className={`text-xs font-semibold px-1.5 py-0.5 rounded ${scoreClass(candidate.ai_score)}`}
          >
            AI {candidate.ai_score}
          </span>
        ) : (
          <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-400">
            Not scored
          </span>
        )}
        {relevance != null && (
          <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-[#f97316]/10 text-[#c2410c]">
            {relevance}% relevant
          </span>
        )}
      </div>
      <p className="flex items-center gap-1 text-xs text-slate-400 mb-3">
        <IconClock className="w-3 h-3" /> {days != null ? `${days}d in stage` : '—'}
      </p>
      <select
        value={candidate.stage}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => onStageChange(candidate.id, e.target.value)}
        className={`w-full text-xs rounded-lg px-2 py-1.5 border-0 font-medium cursor-pointer focus:outline-none ${STAGE_TAG[candidate.stage]}`}
      >
        {STAGES.map((s) => (
          <option key={s} value={s} className="bg-white text-[#1e293b]">
            {STAGE_LABELS[s]}
          </option>
        ))}
      </select>
    </div>
  )
}

function DroppableColumn({ stage, children, count }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  return (
    <div className="flex-1 min-w-[200px] flex flex-col column overflow-hidden">
      <div className="h-1" style={{ background: STAGE_HEX[stage] }} />
      <div className="flex items-center gap-2 px-3 pt-3 pb-2.5 border-b border-[#eef0f3]">
        <span className={`w-2 h-2 rounded-full ${STAGE_DOT[stage]}`} />
        <span className="text-sm font-semibold text-[#1e293b]">{STAGE_LABELS[stage]}</span>
        <span className="ml-auto text-xs font-semibold text-slate-500 bg-[#f1f5f9] rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center">
          {count}
        </span>
      </div>
      <div
        ref={setNodeRef}
        className={`stagger flex-1 space-y-2 min-h-28 p-2.5 transition-colors ${
          isOver ? 'bg-[#2563eb]/[0.06] ring-2 ring-inset ring-[#2563eb]/30' : 'bg-[#fafbfc]'
        }`}
      >
        {children}
        {count === 0 && (
          <div className="flex flex-col items-center gap-1.5 py-8 text-slate-300">
            <IconInbox className="w-6 h-6" />
            <p className="text-xs">No candidates</p>
          </div>
        )}
      </div>
    </div>
  )
}

function GhostAlertPanel({ ghosts, onEmail, onSnooze }) {
  const [open, setOpen] = useState(false)
  const [snoozingId, setSnoozingId] = useState(null)

  async function handleSnooze(c) {
    setSnoozingId(c.id)
    try {
      await api.post(`/api/candidates/${c.id}/snooze`, {})
      onSnooze(c.id)
    } catch {
      /* silently ignore */
    } finally {
      setSnoozingId(null)
    }
  }

  return (
    <div className="bg-rose-50 border-b border-rose-200 shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full px-6 py-2.5 flex items-center gap-2 text-sm text-rose-700 hover:bg-rose-100/60 transition-colors text-left cursor-pointer"
      >
        <IconAlert className="w-4 h-4 text-rose-500" />
        <span className="font-semibold">
          {ghosts.length} candidate{ghosts.length > 1 ? 's' : ''} need attention
        </span>
        <span className="text-rose-500 font-normal">— no contact in 7+ days</span>
        <span className="ml-auto text-xs text-rose-500">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="px-6 pb-3 space-y-2">
          {ghosts.map((c) => (
            <div
              key={c.id}
              className="flex items-center gap-3 bg-white border border-rose-200 rounded-xl px-3 py-2"
            >
              <Avatar name={c.name} size={30} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[#1e293b] truncate">{c.name}</p>
                <p className="text-xs text-rose-600">
                  {c.days_since_contact}d since last contact ·{' '}
                  <span className="capitalize">{c.stage}</span>
                </p>
              </div>
              <button
                onClick={() => onEmail(c.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-[#2563eb]/10 text-[#2563eb] hover:bg-[#2563eb]/20 cursor-pointer transition-colors shrink-0"
              >
                <IconMail className="w-3.5 h-3.5" /> Email
              </button>
              <button
                disabled={snoozingId === c.id}
                onClick={() => handleSnooze(c)}
                className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 disabled:opacity-50 cursor-pointer transition-colors shrink-0"
              >
                {snoozingId === c.id ? '…' : 'Snooze 7d'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function FilterBar({
  query,
  setQuery,
  skill,
  setSkill,
  minScore,
  setMinScore,
  minYears,
  setMinYears,
  needsAttn,
  setNeedsAttn,
  sortBy,
  setSortBy,
  hasMatch,
  total,
  shown,
}) {
  return (
    <div className="px-6 py-3 border-b border-[#e2e8f0] bg-white/60 flex flex-wrap items-center gap-2 shrink-0">
      <div className="relative">
        <IconSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name or email…"
          className="field pl-9 pr-3 py-1.5 text-sm w-48"
        />
      </div>
      <input
        value={skill}
        onChange={(e) => setSkill(e.target.value)}
        placeholder="Has skill… (e.g. Figma)"
        className="field px-3 py-1.5 text-sm w-44"
      />
      <select
        value={minScore}
        onChange={(e) => setMinScore(Number(e.target.value))}
        className="field px-3 py-1.5 text-sm cursor-pointer"
      >
        <option value={0}>Any AI score</option>
        <option value={70}>AI score 70+</option>
        <option value={40}>AI score 40+</option>
      </select>
      <select
        value={minYears}
        onChange={(e) => setMinYears(Number(e.target.value))}
        className="field px-3 py-1.5 text-sm cursor-pointer"
      >
        <option value={0}>Any experience</option>
        <option value={3}>3+ yrs</option>
        <option value={5}>5+ yrs</option>
        <option value={8}>8+ yrs</option>
      </select>
      <select
        value={sortBy}
        onChange={(e) => setSortBy(e.target.value)}
        className="field px-3 py-1.5 text-sm cursor-pointer"
      >
        <option value="recent">Sort: Recent</option>
        <option value="ai">Sort: AI score</option>
        {hasMatch && <option value="match">Sort: Best match</option>}
        <option value="stage_days">Sort: Days in stage</option>
      </select>
      <button
        onClick={() => setNeedsAttn((v) => !v)}
        className={`inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
          needsAttn
            ? 'bg-rose-50 border-rose-300 text-rose-700'
            : 'bg-white border-[#cbd5e1] text-slate-600 hover:bg-slate-50'
        }`}
      >
        <IconAlert className="w-4 h-4" /> Needs attention
      </button>
      <span className="ml-auto text-xs text-slate-400">
        {shown} of {total} shown
      </span>
    </div>
  )
}

export default function PipelinePage() {
  const { jobId } = useParams()
  const nav = useNavigate()
  const [candidates, setCandidates] = useState([])
  const [matchMap, setMatchMap] = useState({})
  const [parsedMap, setParsedMap] = useState({})
  const [gapMap, setGapMap] = useState({})
  const [clusters, setClusters] = useState([])
  const [clusterFilter, setClusterFilter] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [ghosts, setGhosts] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [compareOpen, setCompareOpen] = useState(false)

  // semantic (smart) search
  const [smartQuery, setSmartQuery] = useState('')
  const [searchMap, setSearchMap] = useState(null) // null = inactive
  const [searching, setSearching] = useState(false)

  // filters
  const [query, setQuery] = useState('')
  const [skill, setSkill] = useState('')
  const [minScore, setMinScore] = useState(0)
  const [minYears, setMinYears] = useState(0)
  const [needsAttn, setNeedsAttn] = useState(false)
  const [sortBy, setSortBy] = useState('recent')

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  function handleDragEnd(event) {
    const { active, over } = event
    if (!over) return
    const c = candidates.find((c) => c.id === active.id)
    if (c && c.stage !== over.id) moveStage(active.id, over.id)
  }
  function loadGhosts() {
    return api
      .get(`/api/alerts/${jobId}`)
      .then((res) => setGhosts(res.candidates))
      .catch(() => {})
  }
  function loadMatch() {
    // best-effort: needs embeddings backfilled; ignore failures
    return api
      .get(`/api/match/job/${jobId}`)
      .then((rows) =>
        setMatchMap(
          Object.fromEntries(
            rows.filter((r) => r.match_pct != null).map((r) => [r.candidate_id, r.match_pct])
          )
        )
      )
      .catch(() => {})
  }
  function loadParsed() {
    return api
      .get(`/api/parse/job/${jobId}`)
      .then(setParsedMap)
      .catch(() => {})
  }
  function loadGap() {
    return api
      .get(`/api/parse/gap/${jobId}`)
      .then((res) => setGapMap(res.candidates || {}))
      .catch(() => {})
  }
  function loadClusters() {
    return api
      .get(`/api/match/clusters/${jobId}`)
      .then((res) => setClusters(res.clusters || []))
      .catch(() => {})
  }
  useEffect(() => {
    api
      .get(`/api/candidates/${jobId}`)
      .then(setCandidates)
      .finally(() => setLoading(false))
    loadGhosts()
    loadMatch()
    loadParsed()
    loadGap()
    loadClusters()
  }, [jobId])

  async function runSmartSearch() {
    if (!smartQuery.trim()) return
    setSearching(true)
    try {
      const rows = await api.get(`/api/match/search/${jobId}?q=${encodeURIComponent(smartQuery)}`)
      // Rescale relative to the best match so the top result reads ~100%
      // (raw cosine vs a short query sits low and looks misleadingly weak).
      const top = rows[0]?.similarity || 0
      const rel = (sim) =>
        top > 0 ? Math.max(1, Math.min(100, Math.round((sim / top) * 100))) : null
      setSearchMap(Object.fromEntries(rows.map((r) => [r.candidate_id, rel(r.similarity)])))
    } catch {
      setSearchMap({})
    } finally {
      setSearching(false)
    }
  }
  function clearSmartSearch() {
    setSmartQuery('')
    setSearchMap(null)
  }
  async function moveStage(candidateId, newStage) {
    setCandidates((prev) => prev.map((c) => (c.id === candidateId ? { ...c, stage: newStage } : c)))
    try {
      await api.patch(`/api/candidates/${candidateId}/stage`, { stage: newStage })
      loadGhosts()
    } catch {
      api.get(`/api/candidates/${jobId}`).then(setCandidates)
    }
  }

  function openEmailDrawer(candidateId) {
    const c = candidates.find((c) => c.id === candidateId)
    if (c) setSelected(c)
  }
  function dismissGhost(candidateId) {
    setGhosts((prev) => prev.filter((g) => g.id !== candidateId))
  }
  function toggleSelect(id) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? prev : [...prev, id]
    )
  }

  const ghostIds = new Set(ghosts.map((g) => g.id))

  const clusterMembers =
    clusterFilter == null
      ? null
      : new Set(clusters.find((c) => c.index === clusterFilter)?.members || [])

  const visible = useMemo(() => {
    const sk = skill.trim().toLowerCase()
    let list = candidates.filter((c) => {
      if (searchMap && !(c.id in searchMap)) return false
      if (clusterMembers && !clusterMembers.has(c.id)) return false
      if (query && !`${c.name} ${c.email}`.toLowerCase().includes(query.toLowerCase())) return false
      if (minScore && (c.ai_score == null || c.ai_score < minScore)) return false
      const p = parsedMap[c.id]
      if (sk && !(p?.skills || []).some((s) => s.toLowerCase().includes(sk))) return false
      if (minYears && !(p && p.years_experience != null && p.years_experience >= minYears))
        return false
      if (needsAttn && !ghostIds.has(c.id)) return false
      return true
    })
    // When a semantic search is active, relevance overrides the chosen sort.
    const cmp = searchMap
      ? (a, b) => (searchMap[b.id] ?? -1) - (searchMap[a.id] ?? -1)
      : {
          recent: (a, b) => new Date(b.created_at) - new Date(a.created_at),
          ai: (a, b) => (b.ai_score ?? -1) - (a.ai_score ?? -1),
          match: (a, b) => (matchMap[b.id] ?? -1) - (matchMap[a.id] ?? -1),
          stage_days: (a, b) => new Date(a.created_at) - new Date(b.created_at),
        }[sortBy]
    return [...list].sort(cmp)
  }, [
    candidates,
    query,
    skill,
    minScore,
    minYears,
    needsAttn,
    sortBy,
    matchMap,
    parsedMap,
    ghosts,
    searchMap,
    clusterFilter,
    clusters,
  ])

  const byStage = (stage) => visible.filter((c) => c.stage === stage)
  const selectedCandidates = candidates.filter((c) => selectedIds.includes(c.id))

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="nav-bar sticky top-0 z-20 px-6 py-3 flex items-center gap-3 shrink-0">
        <button
          onClick={() => nav('/jobs')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-[#1e293b] cursor-pointer transition-colors"
        >
          <IconArrowLeft className="w-4 h-4" /> Jobs
        </button>
        <span className="text-slate-300">/</span>
        <span className="text-sm font-semibold text-[#1e293b]">Pipeline</span>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => nav(`/jobs/${jobId}/availability`)}
            className="btn-secondary inline-flex items-center gap-1.5 text-sm px-3 py-1.5"
          >
            <IconCalendar className="w-4 h-4 text-slate-500" /> Slots
          </button>
          <button
            onClick={() => nav(`/jobs/${jobId}/insights`)}
            className="btn-secondary inline-flex items-center gap-1.5 text-sm px-3 py-1.5"
          >
            <IconChart className="w-4 h-4 text-slate-500" /> Insights
          </button>
          <button
            onClick={() => nav(`/jobs/${jobId}/shortlist`)}
            className="btn-primary inline-flex items-center gap-1.5 text-sm px-3 py-1.5"
          >
            <IconSparkles className="w-4 h-4" /> AI shortlist <IconArrowRight className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {!loading && (
        <div className="px-6 pt-4 pb-1 flex items-center gap-2 shrink-0">
          <div className="relative flex-1 max-w-xl">
            <IconSparkles className="w-4 h-4 text-[#f97316] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={smartQuery}
              onChange={(e) => setSmartQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSmartSearch()}
              placeholder="Smart search by meaning… e.g. React dev with fintech experience"
              className="field w-full pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <button
            onClick={runSmartSearch}
            disabled={searching || !smartQuery.trim()}
            className="btn-primary text-sm px-4 py-2 disabled:opacity-50"
          >
            {searching ? 'Searching…' : 'Search'}
          </button>
          {searchMap && (
            <button onClick={clearSmartSearch} className="btn-secondary text-sm px-3 py-2">
              Clear
            </button>
          )}
        </div>
      )}
      {searchMap && (
        <p className="px-6 pb-1 text-xs text-slate-500 shrink-0">
          Ranked by relevance to “{smartQuery}” · {Object.keys(searchMap).length} match
          {Object.keys(searchMap).length !== 1 ? 'es' : ''}
        </p>
      )}

      {ghosts.length > 0 && (
        <GhostAlertPanel ghosts={ghosts} onEmail={openEmailDrawer} onSnooze={dismissGhost} />
      )}

      {!loading && (
        <FilterBar
          query={query}
          setQuery={setQuery}
          skill={skill}
          setSkill={setSkill}
          minScore={minScore}
          setMinScore={setMinScore}
          minYears={minYears}
          setMinYears={setMinYears}
          needsAttn={needsAttn}
          setNeedsAttn={setNeedsAttn}
          sortBy={sortBy}
          setSortBy={setSortBy}
          hasMatch={Object.keys(matchMap).length > 0}
          total={candidates.length}
          shown={visible.length}
        />
      )}

      {!loading && clusters.length > 0 && (
        <div className="px-6 py-2 flex flex-wrap items-center gap-2 shrink-0 border-b border-[#e2e8f0] bg-white/40">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wide">
            <IconUsers className="w-3.5 h-3.5" /> Archetypes
          </span>
          {clusters.map((cl) => (
            <button
              key={cl.index}
              onClick={() => setClusterFilter(clusterFilter === cl.index ? null : cl.index)}
              className={`text-xs px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                clusterFilter === cl.index
                  ? 'bg-[#2563eb] text-white border-[#2563eb]'
                  : 'bg-white border-[#cbd5e1] text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cl.label} · {cl.size}
            </button>
          ))}
          {clusterFilter != null && (
            <button
              onClick={() => setClusterFilter(null)}
              className="text-xs text-slate-400 hover:text-[#2563eb] cursor-pointer"
            >
              clear
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex-1 overflow-x-auto p-6">
          <div className="flex gap-3 items-start min-w-full">
            {STAGES.map((stage) => (
              <div key={stage} className="flex-1 min-w-[200px] column overflow-hidden">
                <div className="h-1" style={{ background: STAGE_HEX[stage] }} />
                <div className="flex items-center gap-2 px-3 pt-3 pb-2.5 border-b border-[#eef0f3]">
                  <span className={`w-2 h-2 rounded-full ${STAGE_DOT[stage]}`} />
                  <span className="text-sm font-semibold text-[#1e293b]">
                    {STAGE_LABELS[stage]}
                  </span>
                </div>
                <div className="p-2.5 space-y-2">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <div
                      key={i}
                      className="bg-white border border-[#e2e8f0] rounded-xl p-3 space-y-2"
                    >
                      <div className="skeleton h-3.5 w-2/3" />
                      <div className="skeleton h-3 w-1/3" />
                      <div className="skeleton h-7 w-full" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
          <div className="flex-1 overflow-x-auto p-6">
            <div className="flex gap-3 items-start min-w-full">
              {STAGES.map((stage) => (
                <DroppableColumn key={stage} stage={stage} count={byStage(stage).length}>
                  {byStage(stage).map((c) => (
                    <CandidateCard
                      key={c.id}
                      candidate={c}
                      matchPct={matchMap[c.id]}
                      relevance={searchMap ? searchMap[c.id] : undefined}
                      onStageChange={moveStage}
                      onClick={() => setSelected(c)}
                      isGhost={ghostIds.has(c.id)}
                      selected={selectedIds.includes(c.id)}
                      onToggleSelect={toggleSelect}
                    />
                  ))}
                </DroppableColumn>
              ))}
            </div>
          </div>
        </DndContext>
      )}

      {/* Compare action bar */}
      {selectedIds.length > 0 && (
        <div className="sticky bottom-0 z-30 bg-white border-t border-[#e2e8f0] shadow-[0_-2px_8px_rgba(16,24,40,0.06)] px-6 py-3 flex items-center gap-3">
          <span className="text-sm font-medium text-[#1e293b]">{selectedIds.length} selected</span>
          <span className="text-xs text-slate-400">Select 2–3 candidates to compare</span>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setSelectedIds([])}
              className="btn-secondary text-sm px-3 py-1.5"
            >
              Clear
            </button>
            <button
              onClick={() => setCompareOpen(true)}
              disabled={selectedIds.length < 2}
              className="btn-primary inline-flex items-center gap-1.5 text-sm px-3 py-1.5 disabled:opacity-50"
            >
              <IconUsers className="w-4 h-4" /> Compare ({selectedIds.length})
            </button>
          </div>
        </div>
      )}

      {selected && (
        <CandidateDrawer
          candidate={selected}
          matchPct={matchMap[selected.id]}
          parsed={parsedMap[selected.id]}
          gap={gapMap[selected.id]}
          onScoreChange={(id, score) => {
            setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ai_score: score } : c)))
            setSelected((s) => (s && s.id === id ? { ...s, ai_score: score } : s))
          }}
          onClose={() => setSelected(null)}
        />
      )}
      {compareOpen && (
        <CompareModal candidates={selectedCandidates} onClose={() => setCompareOpen(false)} />
      )}
    </div>
  )
}
