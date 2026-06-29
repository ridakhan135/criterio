import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { login } from '../auth'
import { IconEye, IconEyeOff, IconCheck } from '../components/Icons'

const PERKS = [
  'AI-ranked shortlists in seconds',
  'A visual pipeline your whole team can read',
  'Warm, on-time candidate communication',
]

export default function LoginPage() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      nav('/jobs')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* ── Brand panel ─────────────────────────────────────────── */}
      <aside
        className="relative hidden lg:flex flex-col justify-between overflow-hidden p-12 xl:p-16 text-white"
        style={{ background: 'linear-gradient(160deg, #1e3a8a 0%, #2563eb 100%)' }}
      >
        {/* faint static decoration */}
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          aria-hidden="true"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-[10px] bg-white text-[#2563eb] grid place-items-center font-bold text-lg">
            C
          </div>
          <span className="text-xl font-bold tracking-tight">Criterio</span>
        </div>

        <div className="relative z-10 max-w-md">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-blue-100/90 bg-white/10 rounded-full px-3 py-1.5">
            Ethical AI hiring
          </span>
          <h1 className="display text-4xl xl:text-[2.75rem] mt-6 leading-[1.12]">
            The hiring workspace that never ghosts a candidate.
          </h1>
          <ul className="mt-8 space-y-3.5">
            {PERKS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[15px] text-blue-50">
                <span className="grid place-items-center w-5 h-5 rounded-full bg-white/15 shrink-0">
                  <IconCheck className="w-3 h-3 text-white" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-sm text-blue-200/80">
          Trusted by fast-moving hiring teams
        </p>
      </aside>

      {/* ── Form panel ──────────────────────────────────────────── */}
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="w-full max-w-sm mx-auto">
          {/* mobile logo */}
          <div className="flex lg:hidden items-center gap-2.5 mb-10">
            <div
              className="w-8 h-8 rounded-[10px] flex items-center justify-center text-white font-bold shadow-sm"
              style={{ background: 'linear-gradient(135deg, #2563eb, #1e3a8a)' }}
            >
              C
            </div>
            <span className="text-lg font-bold tracking-tight text-[#1e293b]">Criterio</span>
          </div>

          <h2 className="display text-3xl text-[#1e293b]">Welcome back</h2>
          <p className="text-[15px] text-slate-500 mt-2 mb-8">Sign in to your hiring workspace.</p>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#334155] mb-1.5">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[#334155] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={show ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field w-full px-3.5 pr-11 py-2.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#334155] rounded-md cursor-pointer transition-colors"
                >
                  {show ? <IconEyeOff className="w-5 h-5" /> : <IconEye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 text-sm disabled:opacity-50"
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            New to Criterio?{' '}
            <Link to="/signup" className="accent-text font-medium">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
