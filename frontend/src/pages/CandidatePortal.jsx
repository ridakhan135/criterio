import { useState, useEffect, useCallback } from 'react'
import Logo from '../components/Logo'

const API = import.meta.env.VITE_API_URL || ''
const TOKEN_KEY = 'criterio_candidate_token'

const STEPS = ['applied', 'screen', 'interview', 'final', 'offer']
const STEP_LABELS = {
  applied: 'Applied',
  screen: 'Phone screen',
  interview: 'Interview',
  final: 'Final round',
  offer: 'Offer',
}
const STAGE_BADGE = {
  applied: 'bg-blue-50 text-blue-700',
  screen: 'bg-blue-50 text-blue-700',
  interview: 'bg-orange-50 text-orange-700',
  final: 'bg-violet-50 text-violet-700',
  offer: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-rose-50 text-rose-700',
}
const STAGE_TEXT = {
  applied: 'Application received',
  screen: 'Phone screen',
  interview: 'Interview',
  final: 'Final round',
  offer: 'Offer',
  rejected: 'Not progressing',
}

function fmtDate(d) {
  return new Date(d).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
function fmtSlot(d) {
  return new Date(d).toLocaleString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ── Horizontal stage stepper ────────────────────────────────────────────────
function Stepper({ stage }) {
  if (stage === 'rejected') return null
  const idx = STEPS.indexOf(stage)
  return (
    <div className="flex items-center mt-5">
      {STEPS.map((s, i) => {
        const done = i < idx,
          current = i === idx
        return (
          <div key={s} className="flex-1 flex flex-col items-center relative">
            {i > 0 && (
              <div
                className={`absolute right-1/2 top-2 h-0.5 w-full -z-0 ${i <= idx ? 'bg-[#2563eb]' : 'bg-slate-200'}`}
              />
            )}
            <div
              className={`relative z-10 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold
              ${done ? 'bg-[#2563eb] text-white' : current ? 'bg-[#2563eb] text-white ring-4 ring-blue-100' : 'bg-slate-200 text-slate-400'}`}
            >
              {done ? '✓' : ''}
            </div>
            <span
              className={`mt-2 text-[11px] text-center ${current ? 'font-semibold text-[#1e293b]' : 'text-slate-400'}`}
            >
              {STEP_LABELS[s]}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ── Inline slot picker (only shown at the interview stage) ───────────────────
function SlotPicker({ slots, onBook, booking }) {
  if (!slots.length)
    return (
      <p className="text-sm text-slate-500 bg-slate-50 rounded-xl px-4 py-3">
        Your interview is the next step — the team is still adding available times. Check back soon.
      </p>
    )
  // group by day
  const byDay = {}
  slots.forEach((s) => {
    const k = new Date(s.starts_at).toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    ;(byDay[k] ||= []).push(s)
  })
  return (
    <div className="space-y-3">
      {Object.entries(byDay).map(([day, ds]) => (
        <div key={day}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
            {day}
          </p>
          <div className="flex flex-wrap gap-2">
            {ds.map((s) => (
              <button
                key={s.id}
                disabled={booking}
                onClick={() => onBook(s.id)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-[#93b4fb] hover:bg-[#f5f8ff] text-sm font-semibold text-[#1e293b] cursor-pointer transition-colors disabled:opacity-50"
              >
                {new Date(s.starts_at).toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                <span className="block text-[10px] font-normal text-slate-400">
                  {s.duration_min} min
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── One application card ─────────────────────────────────────────────────────
function ApplicationCard({ app, token, onChange }) {
  const [booking, setBooking] = useState(false)
  const [err, setErr] = useState('')
  const [rescheduling, setRescheduling] = useState(false)

  async function post(path, slotId, key) {
    setBooking(true)
    setErr('')
    try {
      const r = await fetch(`${API}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ [key]: slotId }),
      })
      if (!r.ok)
        throw new Error((await r.json().catch(() => ({}))).detail || 'Could not update that slot')
      onChange()
    } catch (e) {
      setErr(e.message)
    } finally {
      setBooking(false)
    }
  }
  const book = (slotId) => post('/api/portal/book', slotId, 'slot_id')
  const reschedule = (slotId) => post('/api/portal/reschedule', slotId, 'new_slot_id')

  const rejected = app.stage === 'rejected'
  return (
    <div className="surface p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#1e293b]">{app.job_title}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Applied {fmtDate(app.created_at)}
            {app.last_contact && ` · Last update ${fmtDate(app.last_contact)}`}
          </p>
        </div>
        <span
          className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${STAGE_BADGE[app.stage]}`}
        >
          {STAGE_TEXT[app.stage]}
        </span>
      </div>

      <Stepper stage={app.stage} />

      {/* Booked interview */}
      {app.interview && (
        <div className="mt-5 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3">
          <div className="flex items-start gap-3">
            <svg
              className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            <div className="flex-1">
              <p className="text-sm font-semibold text-emerald-800">Interview scheduled</p>
              <p className="text-sm text-emerald-700">
                {fmtSlot(app.interview.starts_at)} · {app.interview.duration_min} min
              </p>
            </div>
            {app.can_reschedule && (
              <button
                onClick={() => setRescheduling((v) => !v)}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
              >
                {rescheduling ? 'Cancel' : 'Reschedule'}
              </button>
            )}
          </div>
          {rescheduling && (
            <div className="mt-3 pt-3 border-t border-emerald-100">
              <p className="text-xs font-semibold text-emerald-800 mb-2">Pick a new time:</p>
              <SlotPicker slots={app.slots} onBook={reschedule} booking={booking} />
            </div>
          )}
          {err && rescheduling && <p className="text-sm text-rose-600 mt-2">{err}</p>}
        </div>
      )}

      {/* Slot picker — only when at interview stage and not yet booked */}
      {app.can_book && (
        <div className="mt-5">
          <p className="text-sm font-semibold text-[#1e293b] mb-3">
            🎉 You're through to the interview — pick a time that works for you:
          </p>
          <SlotPicker slots={app.slots} onBook={book} booking={booking} />
          {err && <p className="text-sm text-rose-600 mt-2">{err}</p>}
        </div>
      )}

      {/* Feedback prompt after a decision */}
      {(app.stage === 'offer' || rejected) && (
        <a href={`/nps/${app.id}`} className="inline-block mt-5 text-sm accent-text">
          Share feedback on your experience →
        </a>
      )}
    </div>
  )
}

export default function CandidatePortal() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || '')
  const [step, setStep] = useState(token ? 'dashboard' : 'email') // email | code | dashboard
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [devCode, setDevCode] = useState('')
  const [apps, setApps] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadApps = useCallback(async (tok) => {
    setLoading(true)
    try {
      const r = await fetch(`${API}/api/portal/applications`, {
        headers: { Authorization: `Bearer ${tok}` },
      })
      if (r.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY)
        setToken('')
        setStep('email')
        return
      }
      setApps(await r.json())
    } catch {
      setApps([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (token) loadApps(token)
  }, [token, loadApps])

  async function requestCode(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const r = await fetch(`${API}/api/portal/request-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const j = await r.json()
      setDevCode(j.dev_code || '')
      setStep('code')
    } catch {
      setError('Something went wrong — try again.')
    } finally {
      setLoading(false)
    }
  }

  async function verify(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const r = await fetch(`${API}/api/portal/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      })
      if (!r.ok) throw new Error('That code is invalid or expired.')
      const { token: tok } = await r.json()
      sessionStorage.setItem(TOKEN_KEY, tok)
      setToken(tok)
      setStep('dashboard')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  function signOut() {
    sessionStorage.removeItem(TOKEN_KEY)
    setToken('')
    setApps(null)
    setStep('email')
    setEmail('')
    setCode('')
  }

  // ── Email step ─────────────────────────────────────────────────────────────
  if (step === 'email')
    return (
      <Shell>
        <h1 className="display text-3xl sm:text-4xl text-[#1e293b] mb-3">Where do you stand?</h1>
        <p className="text-base text-slate-500 max-w-md mb-8">
          Enter the email you applied with and we'll send you a secure one-time code.
        </p>
        <form onSubmit={requestCode} className="w-full max-w-sm surface p-7 text-left space-y-3">
          <label className="block">
            <span className="text-sm font-semibold text-slate-600">Email</span>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field w-full px-3.5 py-2.5 text-sm mt-1.5"
            />
          </label>
          {error && (
            <p className="text-sm text-rose-600 bg-rose-50 rounded-lg px-3 py-2">{error}</p>
          )}
          <button
            disabled={loading}
            className="btn-primary w-full py-2.5 text-sm disabled:opacity-50"
          >
            {loading ? 'Sending…' : 'Email me a code'}
          </button>
        </form>
      </Shell>
    )

  // ── Code step ──────────────────────────────────────────────────────────────
  if (step === 'code')
    return (
      <Shell>
        <h1 className="display text-3xl text-[#1e293b] mb-3">Check your inbox</h1>
        <p className="text-base text-slate-500 max-w-md mb-8">
          We sent a 6-digit code to <span className="font-semibold text-[#1e293b]">{email}</span>.
        </p>
        <form onSubmit={verify} className="w-full max-w-sm surface p-7 text-left space-y-3">
          {devCode && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
              Dev mode (no email provider): your code is{' '}
              <span className="font-bold tracking-widest">{devCode}</span>
            </p>
          )}
          <input
            inputMode="numeric"
            required
            placeholder="000000"
            value={code}
            maxLength={6}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            className="field w-full px-3.5 py-3 text-center text-2xl tracking-[0.4em] font-semibold"
          />
          {error && (
            <p className="text-sm text-rose-600 bg-rose-50 rounded-lg px-3 py-2">{error}</p>
          )}
          <button
            disabled={loading || code.length < 6}
            className="btn-primary w-full py-2.5 text-sm disabled:opacity-50"
          >
            {loading ? 'Verifying…' : 'View my status'}
          </button>
          <button
            type="button"
            onClick={() => setStep('email')}
            className="w-full text-sm text-slate-400 hover:text-[#1e293b]"
          >
            Use a different email
          </button>
        </form>
      </Shell>
    )

  // ── Dashboard ──────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen px-4 py-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <Logo size="lg" />
          <button onClick={signOut} className="text-sm text-slate-400 hover:text-[#1e293b]">
            Sign out
          </button>
        </div>
        <h1 className="display text-3xl text-[#1e293b] mb-6">Your applications</h1>
        {loading && apps === null ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : !apps?.length ? (
          <div className="surface p-8 text-center">
            <p className="text-base font-semibold text-[#1e293b] mb-1">No applications found</p>
            <p className="text-sm text-slate-500">We couldn't find any applications for {email}.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {apps.map((a) => (
              <ApplicationCard key={a.id} app={a} token={token} onChange={() => loadApps(token)} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Shell({ children }) {
  return (
    <div className="min-h-screen flex flex-col">
      <nav className="px-6 py-5 flex justify-center">
        <Logo />
      </nav>
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-10 text-center">
        {children}
      </div>
    </div>
  )
}
