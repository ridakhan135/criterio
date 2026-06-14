import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { logout, getUser } from '../lib/auth'
import { Plus, Users, Briefcase, LogOut, Link as LinkIcon, XCircle, CheckCircle } from 'lucide-react'

const STATUS_STYLES = {
  open:   'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-500',
}

export default function DashboardPage() {
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState(null)
  const user = getUser()

  useEffect(() => {
    api.get('/api/company/jobs')
      .then(setJobs)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  async function toggleStatus(job) {
    const newStatus = job.status === 'open' ? 'closed' : 'open'
    await api.patch(`/api/company/jobs/${job.id}`, { status: newStatus })
    setJobs(prev => prev.map(j => j.id === job.id ? { ...j, status: newStatus } : j))
  }

  function copyLink(jobId) {
    const url = `${window.location.origin}/apply/${jobId}`
    navigator.clipboard.writeText(url)
    setCopiedId(jobId)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-brand-600">Criterio</h1>
        <div className="flex items-center gap-4">
          {user?.email && <span className="text-sm text-gray-400">{user.email}</span>}
          <button
            onClick={logout}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {/* Page title + create button */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-semibold">Jobs</h2>
            <p className="text-gray-500 text-sm mt-0.5">
              {jobs.length} role{jobs.length !== 1 ? 's' : ''}
            </p>
          </div>
          <Link
            to="/jobs/new"
            className="flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium rounded-lg transition"
          >
            <Plus size={16} /> New job
          </Link>
        </div>

        {/* Jobs table */}
        {loading ? (
          <p className="text-gray-400 text-sm">Loading…</p>
        ) : jobs.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <Briefcase size={40} className="mx-auto mb-3 opacity-40" />
            <p className="font-medium">No jobs yet</p>
            <p className="text-sm mt-1">Create your first role to get started.</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="text-left px-5 py-3 font-medium">Role</th>
                  <th className="text-left px-5 py-3 font-medium">Status</th>
                  <th className="text-left px-5 py-3 font-medium">Applicants</th>
                  <th className="text-left px-5 py-3 font-medium">Created</th>
                  <th className="text-left px-5 py-3 font-medium">Apply link</th>
                  <th className="px-5 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {jobs.map(job => (
                  <tr key={job.id} className="border-b border-gray-50 hover:bg-gray-50 transition">
                    <td className="px-5 py-3.5 font-medium">{job.title}</td>

                    {/* Status badge + toggle */}
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => toggleStatus(job)}
                        title={job.status === 'open' ? 'Click to close role' : 'Click to reopen role'}
                        className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium transition hover:opacity-80 ${STATUS_STYLES[job.status]}`}
                      >
                        {job.status === 'open'
                          ? <><CheckCircle size={11} /> Open</>
                          : <><XCircle size={11} /> Closed</>
                        }
                      </button>
                    </td>

                    <td className="px-5 py-3.5">
                      <span className="flex items-center gap-1.5 text-gray-600">
                        <Users size={13} /> {job.applicant_count}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-gray-400">
                      {new Date(job.created_at).toLocaleDateString('en-GB', {
                        day: 'numeric', month: 'short',
                      })}
                    </td>

                    {/* Copy shareable link */}
                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => copyLink(job.id)}
                        className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-brand-600 transition"
                        title="Copy application link"
                      >
                        <LinkIcon size={13} />
                        {copiedId === job.id ? (
                          <span className="text-green-600 font-medium">Copied!</span>
                        ) : (
                          <span className="font-mono truncate max-w-[140px]">
                            /apply/{job.id.slice(0, 8)}…
                          </span>
                        )}
                      </button>
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="text-brand-600 hover:underline font-medium text-xs"
                      >
                        Pipeline →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  )
}
