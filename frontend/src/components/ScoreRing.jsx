// Circular progress gauge for a 0–100 score.
export default function ScoreRing({ value, label, sub, color = '#2563eb', size = 64 }) {
  const stroke = 6
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(100, value ?? 0))
  const offset = value == null ? circ : circ * (1 - pct / 100)
  return (
    <div className="flex items-center gap-3">
      <svg width={size} height={size} className="shrink-0">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.2,.7,.3,1)' }}
        />
        <text
          x="50%"
          y="50%"
          dominantBaseline="central"
          textAnchor="middle"
          fontSize={Math.round(size * 0.3)}
          fontWeight="700"
          fill="#1e293b"
        >
          {value == null ? '—' : value}
        </text>
      </svg>
      {(label || sub) && (
        <div>
          {label && (
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{label}</p>
          )}
          {sub && <p className="text-sm text-slate-500 mt-0.5">{sub}</p>}
        </div>
      )}
    </div>
  )
}
