import { useState } from 'react'
import { useParams } from 'react-router-dom'
import Logo from '../components/Logo'

const API = import.meta.env.VITE_API_URL || ''

const LABELS = {
  1: 'Terrible',
  2: 'Very bad',
  3: 'Bad',
  4: 'Poor',
  5: 'Mediocre',
  6: 'Okay',
  7: 'Good',
  8: 'Great',
  9: 'Excellent',
  10: 'Outstanding',
}

function tier(n) {
  return n >= 9 ? 'promoter' : n >= 7 ? 'passive' : 'detractor'
}

export default function NpsPage() {
  const { candidateId } = useParams()
  const [score, setScore] = useState(null)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (score === null) return setError('Please select a score from 1 to 10.')
    if (!candidateId) return setError('This survey link is invalid.')
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch(`${API}/api/nps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidate_id: candidateId, score, comment }),
      })
      if (!res.ok) throw new Error('Submission failed')
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="min-h-screen flex flex-col">
        <nav className="px-8 py-6 flex">
          <Logo />
        </nav>
        <div className="flex-1 flex items-center justify-center px-6 pb-20">
          <div className="w-full max-w-md surface p-12 text-center">
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/40">
              <svg
                className="h-8 w-8 text-emerald-600"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <h2 className="display text-2xl text-[#0f172a] mb-2.5">Thank you</h2>
            <p className="text-[15px] leading-relaxed text-[#64748b]">
              Your feedback helps us make the hiring experience better for every candidate who comes
              after you.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const sel = score !== null ? tier(score) : null

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="px-8 py-6 flex">
        <Logo />
      </nav>

      <div className="flex-1 flex items-center justify-center px-6 pb-20">
        <div className="w-full max-w-2xl surface p-10 sm:p-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2563eb] mb-3">
            Candidate feedback
          </p>
          <h1 className="display text-[2rem] leading-tight text-[#0f172a] mb-3">
            How was your experience?
          </h1>
          <p className="text-[15px] leading-relaxed text-[#64748b] max-w-lg">
            How likely are you to recommend this company&rsquo;s hiring process to a friend or
            colleague?
          </p>

          <form onSubmit={submit} className="mt-9 space-y-9">
            {/* Score scale */}
            <div>
              <div className="grid grid-cols-10 gap-2.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
                  const active = score === n
                  const t = tier(n)
                  const activeCls =
                    t === 'promoter'
                      ? 'bg-emerald-500 border-emerald-500 text-white shadow-md shadow-emerald-500/30'
                      : t === 'passive'
                        ? 'bg-amber-400 border-amber-400 text-white shadow-md shadow-amber-400/30'
                        : 'bg-rose-500 border-rose-500 text-white shadow-md shadow-rose-500/30'
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setScore(n)}
                      aria-label={`${n} out of 10 — ${LABELS[n]}`}
                      aria-pressed={active}
                      className={`h-14 rounded-xl border text-base font-bold cursor-pointer transition-colors
                        ${
                          active
                            ? activeCls
                            : 'bg-white border-[#e2e8f0] text-[#475569] hover:border-[#93b4fb] hover:text-[#2563eb] hover:bg-[#f5f8ff]'
                        }`}
                    >
                      {n}
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs font-medium text-[#94a3b8]">
                <span>Not at all likely</span>
                {/* reserved space so layout doesn't jump when a score is picked */}
                <span
                  className={`text-sm font-semibold ${
                    sel === 'promoter'
                      ? 'text-emerald-600'
                      : sel === 'passive'
                        ? 'text-amber-600'
                        : sel === 'detractor'
                          ? 'text-rose-600'
                          : 'text-transparent'
                  }`}
                >
                  {score !== null ? `${score} · ${LABELS[score]}` : '—'}
                </span>
                <span>Extremely likely</span>
              </div>
            </div>

            {/* Comment */}
            <div>
              <label
                htmlFor="nps-comment"
                className="block text-sm font-semibold text-[#334155] mb-2"
              >
                Anything you&rsquo;d like to add?{' '}
                <span className="font-normal text-[#94a3b8]">(optional)</span>
              </label>
              <textarea
                id="nps-comment"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="What went well? What could we have done better?"
                className="field w-full px-4 py-3.5 text-[15px] leading-relaxed resize-none"
              />
            </div>

            {error && (
              <p className="text-sm font-medium text-rose-700 bg-rose-50 border border-rose-100 rounded-xl px-4 py-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || score === null}
              className="btn-primary w-full py-4 text-[15px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Submitting…' : 'Submit feedback'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
