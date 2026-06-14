import { useState } from 'react'

const API = import.meta.env.VITE_API_URL || ''

const STAGES = ['applied', 'screen', 'interview', 'final', 'offer']
const STAGE_LABELS = {
  applied:   'Application received',
  screen:    'Phone screen',
  interview: 'Interview',
  final:     'Final round',
  offer:     'Offer',
  rejected:  'Not progressing',
}

export default function CandidatePortal() {
  const [email, setEmail] = useState('')
  const [applications, setApplications] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function lookup(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch(`${API}/api/apply/status?email=${encodeURIComponent(email)}`)
      if (!res.ok) throw new Error('Could not look up your application')
      setApplications(await res.json())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Initial email-entry screen
  if (applications === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          <h1 className="text-2xl font-semibold text-gray-900 mb-1">Track your application</h1>
          <p className="text-sm text-gray-500 mb-6">Enter the email you applied with to see your status.</p>
          <form onSubmit={lookup} className="space-y-4">
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              disabled={loading}
              className="w-full bg-indigo-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {loading ? 'Checking…' : 'Check status'}
            </button>
          </form>
        </div>
      </div>
    )
  }

  // No applications found for that email
  if (applications.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-gray-200 p-8 text-center">
          <p className="text-gray-900 font-medium mb-2">No applications found</p>
          <p className="text-sm text-gray-500 mb-4">
            We couldn't find any applications for <strong>{email}</strong>.
          </p>
          <button onClick={() => setApplications(null)} className="text-indigo-600 text-sm hover:underline">
            Try a different email
          </button>
        </div>
      </div>
    )
  }

  // Results
  return (
    <div className="min-h-screen bg-gray-50 px-4 py-12">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-gray-900">Your applications</h1>
          <button onClick={() => setApplications(null)} className="text-sm text-gray-400 hover:text-gray-700">
            Check another email
          </button>
        </div>

        {applications.map(app => {
          const stageIdx = STAGES.indexOf(app.stage)
          const isRejected = app.stage === 'rejected'
          return (
            <div key={app.id} className="bg-white border border-gray-200 rounded-xl p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="font-medium text-gray-900">{app.jobs?.title ?? 'Role'}</h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Applied {new Date(app.created_at).toLocaleDateString()}
                    {app.last_contact && ` · Last update ${new Date(app.last_contact).toLocaleDateString()}`}
                  </p>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                  isRejected ? 'bg-red-50 text-red-600' : 'bg-indigo-50 text-indigo-600'
                }`}>
                  {STAGE_LABELS[app.stage]}
                </span>
              </div>

              {!isRejected && (
                <div className="flex gap-1">
                  {STAGES.map((s, i) => (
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
