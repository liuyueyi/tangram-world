interface RingMotifProps {
  className?: string
  /** thickness of the ring in viewBox units */
  thickness?: number
  gap?: number
  opacity?: number
}

const RING_COLORS = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4']

/** Six-colour ring motif drawn from the reference palette. */
export function RingMotif({ className, thickness = 30, gap = 5, opacity = 1 }: RingMotifProps) {
  const r = 60
  const c = 2 * Math.PI * r
  const segment = c / 6
  const visible = segment - gap
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true" style={{ opacity }}>
      {RING_COLORS.map((color, i) => (
        <circle
          key={color}
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={thickness}
          strokeDasharray={`${visible} ${c - visible}`}
          strokeDashoffset="0"
          transform={`rotate(${-90 + i * 60 + (gap / c) * 180} 100 100)`}
        />
      ))}
    </svg>
  )
}

export function RingDots({ className }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      {RING_COLORS.map((c) => (
        <span key={c} className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c }} />
      ))}
    </span>
  )
}
