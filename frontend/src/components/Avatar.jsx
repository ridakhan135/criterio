// Deterministic initial-avatar — same name always gets the same soft colour.
const PALETTE = [
  ['#e0edff', '#1d4ed8'],
  ['#d1fae5', '#047857'],
  ['#fef3c7', '#b45309'],
  ['#ede9fe', '#6d28d9'],
  ['#ffe4e6', '#be123c'],
  ['#cffafe', '#0e7490'],
  ['#ffedd5', '#c2410c'],
  ['#dcfce7', '#15803d'],
]

function colorFor(name) {
  let h = 0
  for (const ch of name || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}

function initials(name) {
  const parts = (name || '').trim().split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?'
}

export default function Avatar({ name, size = 34, className = '' }) {
  const [bg, fg] = colorFor(name)
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-semibold shrink-0 select-none ${className}`}
      style={{
        width: size,
        height: size,
        background: bg,
        color: fg,
        fontSize: Math.round(size * 0.4),
      }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  )
}
