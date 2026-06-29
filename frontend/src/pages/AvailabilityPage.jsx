import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../api'

const DURATIONS = [30, 60]

function fmt(iso) {
  const d = new Date(iso)
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function AvailabilityPage() {
  const { jobId } = useParams()
  const nav = useNavigate()
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('09:00')
  const [duration, setDuration] = useState(30)
  const [adding, setAdding] = useState(false)
  const [msg, setMsg] = useState('')

  function load() {
    return api
      .get(`/api/slots/${jobId}/all`)
      .then(setSlots)
      .catch(() => {})
  }
  useEffect(() => {
    load().finally(() => setLoading(false))
  }, [jobId])

  async function addSlot(e) {
    e.preventDefault()
    setAdding(true)
    setMsg('')
    try {
      const starts_at = new Date(`${date}T${time}:00`).toISOString()
      await api.post('/api/slots', { job_id: jobId, starts_at, duration_mins: duration })
      setMsg('Slot added.')
      await load()
    } catch (err) {
      setMsg(`Error: ${err.message}`)
    } finally {
      setAdding(false)
    }
  }

  async function removeSlot(id) {
    await api.delete(`/api/slots/${id}`).catch(() => {})
    setSlots((prev) => prev.filter((s) => s.id !== id))
  }

  const open = slots.filter((s) => !s.booked)
  const booked = slots.filter((s) => s.booked)

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="nav-bar sticky top-0 z-20 px-6 py-3 flex items-center gap-3">
        <button
          onClick={() => nav(`/jobs/${jobId}/pipeline`)}
          className="text-sm font-medium text-[#6b7280] hover:text-[#1b2333]"
        >
          ← Pipeline
        </button>
        <span className="text-[#c2c7d0]">/</span>
        <span className="text-sm font-semibold text-[#1b2333]">Interview Availability</span>
      </nav>

      <div className="max-w-2xl mx-auto w-full px-6 py-10 space-y-8">
        {/* Add slot form */}
        <div className="surface p-6">
          <h2 className="text-lg font-semibold text-[#1b2333] mb-4">Add availability</h2>
          <form onSubmit={addSlot} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#6b7280] mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  className="field w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6b7280] mb-1">
                  Time (local)
                </label>
                <input
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="field w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6b7280] mb-1">Duration</label>
              <div className="flex gap-2">
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDuration(d)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${
                      duration === d
                        ? 'bg-[#3d5afe] text-white border-[#3d5afe]'
                        : 'bg-white text-[#6b7280] border-[#dfe3ea] hover:border-[#b9c0cc]'
                    }`}
                  >
                    {d} min
                  </button>
                ))}
              </div>
            </div>
            {msg && (
              <p
                className={`text-sm rounded-lg px-3 py-2 ${msg.startsWith('Error') ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}
              >
                {msg}
              </p>
            )}
            <button
              type="submit"
              disabled={adding}
              className="btn-primary px-5 py-2.5 text-sm disabled:opacity-50"
            >
              {adding ? 'Adding…' : '+ Add slot'}
            </button>
          </form>
        </div>

        {/* Booked slots */}
        {booked.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-[#6b7280] uppercase tracking-wide mb-3">
              Booked
            </h3>
            <div className="space-y-2">
              {booked.map((s) => (
                <div key={s.id} className="surface p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#1b2333]">{fmt(s.starts_at)}</p>
                    <p className="text-xs text-[#9aa1ad]">
                      {s.duration_mins} min · {s.candidates?.name ?? 'Unknown'} (
                      {s.candidates?.email})
                    </p>
                  </div>
                  <span className="text-xs font-medium px-2 py-1 rounded-full bg-emerald-50 text-emerald-700">
                    Booked
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Open slots */}
        <div>
          <h3 className="text-sm font-semibold text-[#6b7280] uppercase tracking-wide mb-3">
            Open slots
          </h3>
          {loading ? (
            <p className="text-sm text-[#9aa1ad]">Loading…</p>
          ) : open.length === 0 ? (
            <p className="text-sm text-[#9aa1ad]">No open slots — add some above.</p>
          ) : (
            <div className="space-y-2">
              {open.map((s) => (
                <div key={s.id} className="surface p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#1b2333]">{fmt(s.starts_at)}</p>
                    <p className="text-xs text-[#9aa1ad]">{s.duration_mins} min</p>
                  </div>
                  <button
                    onClick={() => removeSlot(s.id)}
                    className="text-xs text-rose-600 hover:text-rose-800 font-medium"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="text-xs text-[#9aa1ad] border-t border-[#e7e9ee] pt-4">
          Each candidate gets a personal booking link:{' '}
          <code className="bg-[#f6f7f9] px-1.5 py-0.5 rounded text-[#3d5afe]">
            /apply/{jobId}/slots/&lt;candidate-id&gt;
          </code>
        </div>
      </div>
    </div>
  )
}
