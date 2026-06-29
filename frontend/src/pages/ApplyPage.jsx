import { useState } from 'react'
import { useParams } from 'react-router-dom'
import Logo from '../components/Logo'

const API = import.meta.env.VITE_API_URL || ''

export default function ApplyPage() {
  const { jobId } = useParams()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [coverNote, setCoverNote] = useState('')
  const [cv, setCv] = useState(null)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    if (!cv) return setError('Please attach your CV (PDF)')
    if (cv.size > 5 * 1024 * 1024) return setError('CV must be under 5 MB')
    setError('')
    setLoading(true)
    try {
      const form = new FormData()
      form.append('name', name)
      form.append('email', email)
      form.append('cover_note', coverNote)
      form.append('cv', cv)
      const res = await fetch(`${API}/api/apply/${jobId}`, { method: 'POST', body: form })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Submission failed')
      }
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md surface p-8 text-center">
          <div className="text-4xl mb-4">🎉</div>
          <h2 className="text-xl font-semibold text-[#1b2333] mb-2">Application received!</h2>
          <p className="text-sm text-[#6b7280] mb-6">
            Thanks for applying. You can check where you stand at any time — we'll keep you posted.
          </p>
          <a href="/status" className="btn-primary inline-block px-6 py-2.5 text-sm">
            Track my application →
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="px-6 py-5 flex justify-center">
        <Logo />
      </nav>
      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg surface p-8">
          <h1 className="display text-2xl text-[#1b2333] mb-2">Apply for this role</h1>
          <p className="text-sm text-[#6b7280] mb-6">
            Takes about 2 minutes — and you'll always know where you stand.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#1b2333] mb-1.5">Full name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#1b2333] mb-1.5">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#1b2333] mb-1.5">
                CV / Resume <span className="text-[#9aa1ad]">(PDF, max 5 MB)</span>
              </label>
              <input
                type="file"
                accept="application/pdf"
                required
                onChange={(e) => setCv(e.target.files[0])}
                className="w-full text-sm text-[#6b7280] file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-[#eef1ff] file:text-[#3d5afe] hover:file:bg-[#e0e5ff]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#1b2333] mb-1.5">
                Cover note <span className="text-[#9aa1ad]">(optional)</span>
              </label>
              <textarea
                rows={4}
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
                placeholder="Anything you'd like us to know…"
                className="field w-full px-3.5 py-2.5 text-sm resize-none"
              />
            </div>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 text-sm disabled:opacity-50"
            >
              {loading ? 'Submitting…' : 'Submit application'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
