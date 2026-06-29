import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import Logo from '../components/Logo'
import { IconArrowLeft, IconCheck, IconAlert, IconChart } from '../components/Icons'

const BAND_LABEL = { high: 'High (70–100)', medium: 'Medium (40–69)', low: 'Low (0–39)' }
const BAND_COLOR = { high: '#10b981', medium: '#f59e0b', low: '#f43f5e' }

function Stat({ label, value, sub }) {
  return (
    <div className="surface p-5">
      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{label}</p>
      <p className="text-3xl font-bold text-[#1e293b] mt-1 leading-none">{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-1.5">{sub}</p>}
    </div>
  )
}

export default function FairnessPage() {
  const nav = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [retention, setRetention] = useState(null)
  const [purging, setPurging] = useState(false)

  useEffect(() => {
    // Retry once — the shared backend client can throw a transient read error
    // under concurrent load.
    const get = (path, n = 1) =>
      api.get(path).catch((e) => (n > 0 ? get(path, n - 1) : Promise.reject(e)))
    get('/api/ml/fairness')
      .then(setData)
      .catch((e) => setError(e.message))
    get('/api/gdpr/eligible')
      .then(setRetention)
      .catch(() => {})
  }, [])

  async function runPurge() {
    if (!retention?.count) return
    if (
      !window.confirm(
        `Permanently delete ${retention.count} candidate record(s) past the retention window? This cannot be undone.`
      )
    )
      return
    setPurging(true)
    try {
      await api.post('/api/gdpr/purge?dry_run=false', {})
      setRetention({ count: 0, candidates: [] })
    } catch (e) {
      setError(e.message)
    } finally {
      setPurging(false)
    }
  }

  return (
    <div className="min-h-screen">
      <nav className="sticky top-0 z-20 nav-bar px-6 py-3 flex items-center gap-3">
        <button
          onClick={() => nav('/jobs')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-[#1e293b] cursor-pointer transition-colors"
        >
          <IconArrowLeft className="w-4 h-4" /> Jobs
        </button>
        <span className="text-slate-300">/</span>
        <span className="text-sm font-semibold text-[#1e293b]">AI fairness</span>
      </nav>

      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-center gap-2 mb-1.5">
          <IconChart className="w-5 h-5 text-[#2563eb]" />
          <h1 className="display text-3xl text-[#1e293b]">AI fairness &amp; audit</h1>
        </div>
        <p className="text-base text-slate-500 mb-8">
          Monitor how AI scores are distributed and whether they translate into fair outcomes across
          score bands.
        </p>

        {error && (
          <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-4">{error}</p>
        )}
        {!data ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <>
            <div className="grid sm:grid-cols-3 gap-4 mb-8">
              <Stat
                label="Candidates scored"
                value={`${data.scored_pct}%`}
                sub={`${data.scored} of ${data.total} candidates`}
              />
              <Stat
                label="Four-fifths ratio"
                value={data.four_fifths != null ? data.four_fifths : '—'}
                sub="Lowest band's advance rate ÷ highest"
              />
              <div className={`surface p-5 ${data.four_fifths_pass ? '' : 'ring-2 ring-rose-300'}`}>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
                  Adverse-impact check
                </p>
                <p
                  className={`text-2xl font-bold mt-1 inline-flex items-center gap-2 ${data.four_fifths_pass ? 'text-emerald-700' : 'text-rose-700'}`}
                >
                  {data.four_fifths_pass ? (
                    <>
                      <IconCheck className="w-5 h-5" /> Pass
                    </>
                  ) : (
                    <>
                      <IconAlert className="w-5 h-5" /> Review
                    </>
                  )}
                </p>
                <p className="text-xs text-slate-500 mt-1.5">≥ 0.80 passes the 80% rule</p>
              </div>
            </div>

            {data.alerts?.length > 0 && (
              <div className="border-2 border-amber-300 bg-amber-50 rounded-xl p-4 mb-8">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-800 mb-2">
                  <IconAlert className="w-4 h-4" /> Bias alert — {data.alerts.length} cohort
                  {data.alerts.length !== 1 ? 's' : ''} scoring 15+ points below average
                </p>
                <div className="space-y-1">
                  {data.alerts.map((a, i) => (
                    <p key={i} className="text-sm text-amber-900">
                      <span className="font-medium">{a.cohort}</span> — avg {a.avg} vs{' '}
                      {data.overall_avg} overall
                      <span className="font-semibold"> ({a.delta} below)</span> · {a.n} scored
                    </p>
                  ))}
                </div>
                <p className="text-xs text-amber-700 mt-2">
                  Review the JD and AI reasoning for these cohorts — a large gap can indicate
                  scoring skew.
                </p>
              </div>
            )}

            <div className="surface p-6 mb-8">
              <h2 className="text-base font-semibold text-[#1e293b] mb-4 flex items-center gap-2">
                Outcomes by AI-score band
                {data.overall_avg != null && (
                  <span className="text-xs font-normal text-slate-400">
                    · overall avg {data.overall_avg}
                  </span>
                )}
              </h2>
              <div className="space-y-4">
                {data.bands.map((b) => (
                  <div key={b.band}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="font-medium text-[#1e293b]">{BAND_LABEL[b.band]}</span>
                      <span className="text-slate-500">
                        {b.count} candidate{b.count !== 1 ? 's' : ''} · {b.advanced} advanced ·{' '}
                        {b.rejected} rejected
                        {b.advance_rate != null && (
                          <span className="font-semibold text-[#1e293b]">
                            {' '}
                            · {Math.round(b.advance_rate * 100)}% advance
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(b.advance_rate ?? 0) * 100}%`,
                          background: BAND_COLOR[b.band],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface p-6">
              <h2 className="text-base font-semibold text-[#1e293b] mb-1">
                Recent AI scoring decisions
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Every AI score is logged with its reasoning for auditability.
              </p>
              {data.recent_audit.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No logged scoring runs yet. Scores logged via the AI screening step appear here
                  with their reasoning.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.recent_audit.map((r, i) => (
                    <div key={i} className="border border-[#e2e8f0] rounded-lg p-3 bg-[#f8fafc]">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-sm text-[#1e293b]">
                          {r.name || 'Candidate'}
                        </span>
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                          Score {r.score}
                        </span>
                      </div>
                      {r.reasoning && (
                        <p className="text-sm text-slate-600 leading-relaxed">{r.reasoning}</p>
                      )}
                      <p className="text-xs text-slate-400 mt-1">
                        {r.created_at ? new Date(r.created_at).toLocaleString() : ''}
                        {r.model_version ? ` · ${r.model_version}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="surface p-6 mt-8">
              <h2 className="text-base font-semibold text-[#1e293b] mb-1">Data retention (GDPR)</h2>
              <p className="text-xs text-slate-500 mb-4">
                Candidate data is automatically deleted 12 months after the final decision (a weekly
                job removes records and their CV files). You can also purge eligible records now.
              </p>
              {retention == null ? (
                <p className="text-sm text-slate-400">Checking…</p>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-[#1e293b]">
                    <span className="font-semibold">{retention.count}</span> record
                    {retention.count !== 1 ? 's' : ''} past the retention window
                  </span>
                  <button
                    onClick={runPurge}
                    disabled={purging || !retention.count}
                    className="btn-secondary text-sm px-3 py-1.5 ml-auto disabled:opacity-50"
                  >
                    {purging ? 'Purging…' : 'Purge now'}
                  </button>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-400 mt-6 leading-relaxed">
              Note: Criterio intentionally does not collect protected characteristics (gender, age,
              ethnicity), so this dashboard monitors fairness via{' '}
              <span className="font-medium">
                score distribution and outcome rates across score bands
              </span>{' '}
              rather than demographic groups. The four-fifths rule here compares advance rates
              between the highest and lowest score bands.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
