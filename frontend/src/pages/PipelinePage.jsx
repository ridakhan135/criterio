import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api'

const STAGES = ['applied', 'screen', 'interview', 'final', 'offer', 'rejected']
const STAGE_LABELS = {
  applied:   'Applied',
  screen:    'Phone Screen',
  interview: 'Interview',
  final:     'Final Round',
  offer:     'Offer',
  rejected:  'Rejected',
}
const STAGE_COLORS = {
  applied:   'bg-gray-100 text-gray-700',
  screen:    'bg-blue-50 text-blue-700',
  interview: 'bg-yellow-50 text-yellow-700',
  final:     'bg-purple-50 text-purple-700',
  offer:     'bg-green-50 text-green-700',
  rejected:  'bg-red-50 text-red-600',
}

function daysSince(dateStr) {
  if (!dateStr) return null
  const diff = Date.now() - new Date(dateStr).getTime()
  return Math.floor(diff / 86400000)
}

function CandidateDrawer({ candidate, onClose }) {
  const [notes, setNotes] = useState([])
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [cvLoading, setCvLoading] = useState(false)
  const days = daysSince(candidate.created_at)

  useEffect(() => {
    api.get(`/api/candidates/${candidate.id}/notes`).then(setNotes).catch(() => {})
  }, [candidate.id])

  async function addNote(e) {
    e.preventDefault()
    if (!body.trim()) return
    setSaving(true)
    try {
      const note = await api.post(`/api/candidates/${candidate.id}/notes`, { body })
      setNotes(prev => [...prev, note])
      setBody('')
    } finally {
      setSaving(false)
    }
  }

  async function viewResume() {
    setCvLoading(true)
    try {
      const { url } = await api.get(`/api/candidate/${candidate.id}/cv`)
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      alert(err.message)
    } finally {
      setCvLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex">
      <div className="flex-1 bg-black/30" onClick={onClose} />
      <div className="w-[26rem] bg-white h-full flex flex-col shadow-xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-200 flex items-start justify-between">
          <div>
            <p className="text-lg font-semibold text-gray-900">{candidate.name}</p>
            <a href={`mailto:${candidate.email}`} className="text-sm text-indigo-600 hover:underline">
              {candidate.email}
            </a>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Quick facts */}
          <div className="px-5 py-4 grid grid-cols-2 gap-3 border-b border-gray-100">
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">AI score</p>
              <p className="text-sm font-medium text-gray-900">
                {candidate.ai_score != null ? `${candidate.ai_score} / 100` : 'Not scored'}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">Current stage</p>
              <p className="text-sm font-medium text-gray-900">{STAGE_LABELS[candidate.stage]}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">Applied</p>
              <p className="text-sm font-medium text-gray-900">{days != null ? `${days} days ago` : '—'}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide">Last contact</p>
              <p className="text-sm font-medium text-gray-900">
                {candidate.last_contact ? new Date(candidate.last_contact).toLocaleDateString() : '—'}
              </p>
            </div>
          </div>

          {/* Resume */}
          <div className="px-5 py-4 border-b border-gray-100">
            <p className="text-xs text-gray-400 uppercase tracking-wide mb-2">Resume</p>
            <button
              onClick={viewResume}
              disabled={cvLoading}
              className="inline-flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium px-3 py-2 rounded-lg disabled:opacity-50"
            >
              📄 {cvLoading ? 'Opening…' : 'View resume (PDF)'}
            </button>
          </div>

          {/* Cover note */}
          {candidate.cover_note && (
            <div className="px-5 py-4 border-b border-gray-100">
              <p className="text-xs text-gray-400 uppercase tracking-wide mb-2">Cover note</p>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{candidate.cover_note}</p>
            </div>
          )}

          {/* Notes */}
          <div className="px-5 py-4">
            <p className="text-xs text-gray-400 uppercase tracking-wide mb-2">Notes</p>
            <div className="space-y-2">
              {notes.length === 0 && <p className="text-sm text-gray-400">No notes yet.</p>}
              {notes.map(n => (
                <div key={n.id} className="bg-gray-50 rounded-lg p-3">
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{n.body}</p>
                  <p className="text-xs text-gray-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Add note */}
        <form onSubmit={addNote} className="px-5 py-4 border-t border-gray-200 flex gap-2">
          <input
            value={body}
            onChange={e => setBody(e.target.value)}
            placeholder="Add a note…"
            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={saving || !body.trim()}
            className="bg-indigo-600 text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-40"
          >
            Add
          </button>
        </form>
      </div>
    </div>
  )
}

function CandidateCard({ candidate, onStageChange, onClick }) {
  const days = daysSince(candidate.created_at)

  return (
    <div
      className="bg-white border border-gray-200 rounded-xl p-3 cursor-pointer hover:shadow-md transition-shadow"
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="font-medium text-sm text-gray-900 leading-tight">{candidate.name}</p>
        {candidate.ai_score != null && (
          <span className={`text-xs font-semibold px-1.5 py-0.5 rounded flex-shrink-0 ${
            candidate.ai_score >= 70 ? 'bg-green-100 text-green-700' :
            candidate.ai_score >= 40 ? 'bg-yellow-100 text-yellow-700' :
            'bg-red-100 text-red-600'
          }`}>
            {candidate.ai_score}
          </span>
        )}
      </div>
      <p className="text-xs text-gray-400 mb-3">{days != null ? `${days}d ago` : ''}</p>

      <select
        value={candidate.stage}
        onClick={e => e.stopPropagation()}
        onChange={e => onStageChange(candidate.id, e.target.value)}
        className={`w-full text-xs rounded-lg px-2 py-1.5 border-0 font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-400 ${STAGE_COLORS[candidate.stage]}`}
      >
        {STAGES.map(s => (
          <option key={s} value={s}>{STAGE_LABELS[s]}</option>
        ))}
      </select>
    </div>
  )
}

export default function PipelinePage() {
  const { jobId } = useParams()
  const nav = useNavigate()
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    api.get(`/api/candidates/${jobId}`)
      .then(setCandidates)
      .finally(() => setLoading(false))
  }, [jobId])

  async function moveStage(candidateId, newStage) {
    setCandidates(prev =>
      prev.map(c => c.id === candidateId ? { ...c, stage: newStage } : c)
    )
    try {
      await api.patch(`/api/candidates/${candidateId}/stage`, { stage: newStage })
    } catch {
      // revert on failure — refetch
      api.get(`/api/candidates/${jobId}`).then(setCandidates)
    }
  }

  const byStage = stage => candidates.filter(c => c.stage === stage)

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <nav className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-3">
        <button onClick={() => nav('/jobs')} className="text-sm text-gray-400 hover:text-gray-700">← Jobs</button>
        <span className="text-gray-300">/</span>
        <span className="text-sm font-medium text-gray-900">Pipeline</span>
      </nav>

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-sm text-gray-400">Loading…</div>
      ) : (
        <div className="flex-1 overflow-x-auto p-6">
          <div className="flex gap-4 h-full min-w-max">
            {STAGES.map(stage => (
              <div key={stage} className="w-60 flex flex-col">
                <div className="flex items-center justify-between mb-3">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STAGE_COLORS[stage]}`}>
                    {STAGE_LABELS[stage]}
                  </span>
                  <span className="text-xs text-gray-400">{byStage(stage).length}</span>
                </div>
                <div className="flex-1 space-y-2 min-h-32">
                  {byStage(stage).map(c => (
                    <CandidateCard
                      key={c.id}
                      candidate={c}
                      onStageChange={moveStage}
                      onClick={() => setSelected(c)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <CandidateDrawer candidate={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
