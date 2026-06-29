import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { logout, getUser } from '../auth'
import Logo from '../components/Logo'
import {
  IconClose,
  IconArrowRight,
  IconSparkles,
  IconDoc,
  IconInbox,
  IconSpinner,
} from '../components/Icons'
import { toast } from '../components/Toast'

const Spin = () => <IconSpinner className="w-4 h-4 animate-spin" />

function fmtDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function StatusBadge({ status }) {
  const open = status === 'open'
  return (
    <span
      className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
        open ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${open ? 'bg-emerald-500' : 'bg-gray-400'}`} />
      {status}
    </span>
  )
}

function JobModal({ job, onClose, onSaved, onShortlist, onPipeline }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(job.title)
  const [description, setDescription] = useState(job.description)
  const [status, setStatus] = useState(job.status)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const updated = await api.patch(`/api/company/jobs/${job.id}`, { title, description, status })
      onSaved(updated)
      setEditing(false)
      toast.success('Job updated')
    } catch (err) {
      setError(err.message)
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleStatus() {
    const next = job.status === 'open' ? 'closed' : 'open'
    setSaving(true)
    setError('')
    try {
      const updated = await api.patch(`/api/company/jobs/${job.id}`, { status: next })
      onSaved(updated)
      setStatus(next)
      toast.success(next === 'open' ? 'Job reopened' : 'Job closed')
    } catch (err) {
      setError(err.message)
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(`${window.location.origin}/apply/${job.id}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#1e293b]/40 animate-overlay" onClick={onClose} />
      <div className="relative surface w-full max-w-2xl max-h-[88vh] flex flex-col animate-pop">
        {/* header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-[#e2e8f0]">
          <div className="min-w-0">
            {editing ? (
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field w-full px-3 py-2 text-base font-semibold"
              />
            ) : (
              <h2 className="text-xl font-semibold text-[#1e293b] leading-snug">{job.title}</h2>
            )}
            <div className="flex items-center gap-3 mt-2 text-sm text-slate-500 flex-wrap">
              <StatusBadge status={status} />
              <span>Posted {fmtDate(job.created_at)}</span>
              <span className="text-slate-300">·</span>
              <span>
                <span className="font-semibold text-[#1e293b]">{job.applicant_count ?? 0}</span>{' '}
                applicants
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#1e293b] hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        {/* body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-4">{error}</p>
          )}
          {editing ? (
            <form id="job-edit" onSubmit={save} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#334155] mb-1.5">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="field px-3 py-2 text-sm cursor-pointer"
                >
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#334155] mb-1.5">
                  Job description
                </label>
                <textarea
                  required
                  rows={12}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="field w-full px-3.5 py-2.5 text-sm resize-none"
                />
              </div>
            </form>
          ) : (
            <>
              <button
                onClick={copyLink}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#2563eb] cursor-pointer transition-colors mb-4"
              >
                <IconDoc className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Copy public apply link'}
              </button>
              <p className="text-sm text-[#334155] whitespace-pre-wrap leading-relaxed">
                {job.description}
              </p>
            </>
          )}
        </div>

        {/* footer */}
        <div className="flex items-center gap-2 px-6 py-4 border-t border-[#e2e8f0] flex-wrap">
          {editing ? (
            <>
              <button
                form="job-edit"
                type="submit"
                disabled={saving}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Spin /> Saving…
                  </>
                ) : (
                  'Save changes'
                )}
              </button>
              <button
                onClick={() => {
                  setEditing(false)
                  setTitle(job.title)
                  setDescription(job.description)
                  setStatus(job.status)
                }}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button onClick={() => setEditing(true)} className="btn-secondary px-4 py-2 text-sm">
                Edit job
              </button>
              <button
                onClick={toggleStatus}
                disabled={saving}
                className="btn-secondary px-4 py-2 text-sm disabled:opacity-50"
              >
                {job.status === 'open' ? 'Close job' : 'Reopen job'}
              </button>
              <div className="ml-auto flex gap-2">
                <button
                  onClick={() => onShortlist(job.id)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                >
                  <IconSparkles className="w-4 h-4 text-[#f97316]" /> Shortlist
                </button>
                <button
                  onClick={() => onPipeline(job.id)}
                  className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                >
                  Pipeline <IconArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function JobsPage() {
  const nav = useNavigate()
  const user = getUser()
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    api
      .get('/api/company/jobs')
      .then(setJobs)
      .catch(() => setError('Failed to load jobs'))
      .finally(() => setLoading(false))
  }, [])

  async function createJob(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const job = await api.post('/api/company/jobs', { title, description, status: 'open' })
      setJobs((prev) => [job, ...prev])
      setTitle('')
      setDescription('')
      setShowForm(false)
      toast.success('Job created')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  function onSaved(updated) {
    setJobs((prev) => prev.map((j) => (j.id === updated.id ? { ...j, ...updated } : j)))
    setSelected((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev))
  }

  return (
    <div className="min-h-screen">
      <nav className="sticky top-0 z-20 nav-bar px-6 py-3 flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-3">
          <button onClick={() => nav('/fairness')} className="btn-secondary text-sm px-3 py-1.5">
            AI fairness
          </button>
          <span className="text-sm text-slate-500 hidden sm:inline">{user?.email}</span>
          <button onClick={logout} className="btn-secondary text-sm px-3 py-1.5">
            Sign out
          </button>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-end justify-between mb-8 gap-4 flex-wrap">
          <div>
            <h1 className="display text-3xl text-[#1e293b]">Jobs</h1>
            <p className="text-base text-slate-500 mt-1.5">
              Post roles, screen with AI, and move people through your pipeline.
            </p>
          </div>
          <button onClick={() => setShowForm(true)} className="btn-primary px-4 py-2.5 text-sm">
            + New job
          </button>
        </div>

        {showForm && (
          <form onSubmit={createJob} className="surface p-6 mb-8 space-y-4">
            <h2 className="text-base font-semibold text-[#1e293b]">New job listing</h2>
            <div>
              <label className="block text-sm font-medium text-[#334155] mb-1.5">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Product Designer"
                className="field w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#334155] mb-1.5">
                Job description
              </label>
              <textarea
                required
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Paste the full job description here…"
                className="field w-full px-3.5 py-2.5 text-sm resize-none"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-sm disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Spin /> Saving…
                  </>
                ) : (
                  'Create job'
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-secondary px-4 py-2.5 text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {error && (
          <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-4">{error}</p>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : jobs.length === 0 ? (
          <div className="surface text-center py-20">
            <IconInbox className="w-9 h-9 text-slate-300 mx-auto mb-3" />
            <p className="text-base font-semibold text-[#1e293b]">No jobs yet</p>
            <p className="text-sm text-slate-500 mt-1">
              Create your first job listing to get started
            </p>
            <button
              onClick={() => setShowForm(true)}
              className="btn-primary px-4 py-2 text-sm mt-4"
            >
              + New job
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4 stagger">
            {jobs.map((job) => (
              <div key={job.id} className="surface lift p-5 flex flex-col">
                <button
                  onClick={() => setSelected(job)}
                  className="text-left flex items-start justify-between gap-3 mb-4 group cursor-pointer"
                >
                  <h3 className="text-base font-semibold text-[#1e293b] leading-snug group-hover:text-[#2563eb] transition-colors">
                    {job.title}
                  </h3>
                  <StatusBadge status={job.status} />
                </button>

                <div className="flex items-center gap-3 mb-6 text-sm text-slate-500">
                  <span>
                    <span className="font-semibold text-[#1e293b]">{job.applicant_count ?? 0}</span>{' '}
                    applicants
                  </span>
                  <button
                    onClick={() => setSelected(job)}
                    className="text-xs font-medium text-slate-500 hover:text-[#2563eb] cursor-pointer transition-colors"
                  >
                    View details
                  </button>
                </div>

                <div className="mt-auto flex gap-2">
                  <button
                    onClick={() => nav(`/jobs/${job.id}/shortlist`)}
                    className="btn-secondary inline-flex items-center justify-center gap-1.5 flex-1 text-sm py-2.5"
                  >
                    <IconSparkles className="w-4 h-4 text-[#f97316]" /> Shortlist
                  </button>
                  <button
                    onClick={() => nav(`/jobs/${job.id}/pipeline`)}
                    className="btn-primary inline-flex items-center justify-center gap-1.5 flex-1 text-sm py-2.5"
                  >
                    Pipeline <IconArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <JobModal
          job={selected}
          onClose={() => setSelected(null)}
          onSaved={onSaved}
          onShortlist={(id) => nav(`/jobs/${id}/shortlist`)}
          onPipeline={(id) => nav(`/jobs/${id}/pipeline`)}
        />
      )}
    </div>
  )
}
