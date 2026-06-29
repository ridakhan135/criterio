import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { signupAndLogin } from '../auth'
import Logo from '../components/Logo'

export default function SignupPage() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const loggedIn = await signupAndLogin(email, password)
      if (loggedIn) nav('/jobs')
      else setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm surface p-8 text-center">
          <div className="text-4xl mb-4">📬</div>
          <h2 className="text-lg font-semibold text-[#1b2333] mb-2">Check your email</h2>
          <p className="text-sm text-[#6b7280]">
            We sent a confirmation link to{' '}
            <span className="text-[#1b2333] font-medium">{email}</span>. Activate your account, then{' '}
            <Link to="/login" className="accent-text font-medium">
              sign in
            </Link>
            .
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="px-6 py-5">
        <Logo />
      </nav>
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-10 text-center">
        <h1 className="display text-3xl sm:text-4xl text-[#1b2333] mb-3">Get started free</h1>
        <p className="text-lg text-[#6b7280] max-w-md mb-10">
          Set up your hiring workspace in under a minute.
        </p>

        <div className="w-full max-w-sm surface p-7 text-left">
          <h2 className="text-lg font-semibold text-[#1b2333] mb-5">Create your account</h2>
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="email"
              required
              placeholder="Work email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field w-full px-3.5 py-2.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (8+ characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field w-full px-3.5 py-2.5 text-sm"
            />
            {error && (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 text-sm disabled:opacity-50"
            >
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p className="mt-5 text-center text-sm text-[#6b7280]">
            Already have an account?{' '}
            <Link to="/login" className="accent-text font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
