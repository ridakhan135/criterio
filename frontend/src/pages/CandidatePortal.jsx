import { useState, useEffect } from 'react'
import { api } from '../api'

const STAGES = ['applied', 'screen', 'interview', 'final', 'offer', 'rejected']
const STAGE_LABELS = {
  applied:   'Application received',
  screen:    'Phone screen',
  interview: 'Interview',
  final:     'Final round',
  offer:     'Offer',
  rejected:  'Not progressing',
}

export default function CandidatePortal() {
  const [applications, setApplications] = useState([])
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/candidate/status')
      .then(setApplications)
      .catch(() => {}) // not logged in yet — show magic link form
      .finally(() => setLoading(false))
  }, [])

  async function requestLink(e) {
    e.preventDefault()
    try {
      await api.post('/api/company/auth/magic-link', null, { params: { email } })
      setSent(true)
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-gray-400">Loading…</div>

  if (applications.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          {sent ? (
            <div className="text-center">
              <div className="text-4xl mb-4">📬</div>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Check your inbox</h2>
              <p className="text-sm text-gray-500">We sent a sign-in link to <strong>{email}</strong>.</p>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-semibold text-gray-900 mb-1">Track your application</h1>
              <p className="text-sm text-gray-500 mb-6">Enter the email you applied with and we'll send you a sign-in link.</p>
              <form onSubmit={requestLink} className="space-y-4">
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button className="w-full bg-indigo-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-indigo-700">
                  Send link
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="max-w-2xl mx-auto space-y-6">
        <h1 className="text-2xl font-semibold text-gray-900">Your applications</h1>
        {applications.map(app => {
          const stageIdx = STAGES.indexOf(app.stage)
          const isRejected = app.stage === 'rejected'
          return (
            <div key={app.id} className="bg-white border border-gray-200 rounded-xl p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="font-medium text-gray-900">{app.jobs?.title ?? 'Role'}</h2>
                  {app.last_contact && (
                    <p className="text-xs text-gray-400 mt-0.5">
                      Last update: {new Date(app.last_contact).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                  isRejected ? 'bg-red-50 text-red-600' : 'bg-indigo-50 text-indigo-600'
                }`}>
                  {STAGE_LABELS[app.stage]}
                </span>
              </div>

              {!isRejected && (
                <div className="flex gap-1">
                  {STAGES.filter(s => s !== 'rejected').map((s, i) => (
                    <div
                      key={s}
                      className={`flex-1 h-1.5 rounded-full ${i <= stageIdx ? 'bg-indigo-500' : 'bg-gray-100'}`}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
