import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import Logo from '../components/Logo'

const API = import.meta.env.VITE_API_URL || ''

function fmt(iso) {
  const d = new Date(iso)
  return {
    date: d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
    time: d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
  }
}

export default function SlotPickerPage() {
  const { jobId, candidateId } = useParams()
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(true)
  const [booking, setBooking] = useState(null)
  const [booked, setBooked] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`${API}/api/slots/${jobId}`)
      .then((r) => r.json())
      .then(setSlots)
      .catch(() => setError('Could not load available slots.'))
      .finally(() => setLoading(false))
  }, [jobId])

  async function book(slot) {
    if (!candidateId) return setError('No candidate ID in URL.')
    setBooking(slot.id)
    setError('')
    try {
      const res = await fetch(`${API}/api/slots/${slot.id}/book`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidate_id: candidateId }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || 'Booking failed')
      }
      const data = await res.json().catch(() => ({}))
      setBooked({ ...slot, invite_sent: data.invite_sent })
    } catch (err) {
      setError(err.message)
    } finally {
      setBooking(null)
    }
  }

  // Group slots by date
  const grouped = slots.reduce((acc, s) => {
    const key = new Date(s.starts_at).toDateString()
    ;(acc[key] = acc[key] || []).push(s)
    return acc
  }, {})

  if (booked) {
    const { date, time } = fmt(booked.starts_at)
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md surface p-8 text-center">
          <div className="text-4xl mb-4">🗓</div>
          <h2 className="text-xl font-semibold text-[#1b2333] mb-2">Interview confirmed!</h2>
          <p className="text-sm text-[#6b7280] mb-1">{date}</p>
          <p className="text-2xl font-bold text-[#1b2333] mb-4">{time}</p>
          <p className="text-sm text-[#6b7280]">
            {booked.invite_sent
              ? 'A calendar invite has been sent to your email.'
              : "You're all set — we've saved your interview time."}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <nav className="px-6 py-5 flex justify-center">
        <Logo />
      </nav>
      <div className="flex-1 px-4 py-6 max-w-xl mx-auto w-full">
        <h1 className="display text-2xl text-[#1b2333] mb-1">Pick a time</h1>
        <p className="text-sm text-[#6b7280] mb-6">
          Choose a slot that works for you — you'll get a calendar invite instantly.
        </p>

        {error && (
          <p className="text-sm text-rose-600 bg-rose-50 rounded-lg px-3 py-2 mb-4">{error}</p>
        )}

        {loading ? (
          <p className="text-sm text-[#9aa1ad]">Loading slots…</p>
        ) : slots.length === 0 ? (
          <div className="surface p-6 text-center">
            <p className="text-sm font-medium text-[#1b2333] mb-1">No slots available yet</p>
            <p className="text-sm text-[#6b7280]">
              The hiring team hasn't added availability yet — check back soon.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(grouped).map(([dateKey, daySlots]) => {
              const { date } = fmt(daySlots[0].starts_at)
              return (
                <div key={dateKey}>
                  <p className="text-xs font-semibold text-[#6b7280] uppercase tracking-wide mb-2">
                    {date}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {daySlots.map((s) => {
                      const { time } = fmt(s.starts_at)
                      return (
                        <button
                          key={s.id}
                          onClick={() => book(s)}
                          disabled={booking === s.id}
                          className="surface card-hover text-center py-3 px-2 disabled:opacity-50"
                        >
                          <p className="text-sm font-semibold text-[#1b2333]">{time}</p>
                          <p className="text-xs text-[#9aa1ad]">{s.duration_mins} min</p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
