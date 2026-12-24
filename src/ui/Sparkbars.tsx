import type { SeriesPoint } from '../data/query'

interface SparkbarsProps {
  series: SeriesPoint[]
  peak: number
  color: string
  unusual: Set<number>
  label: string
}

/** The ring of a system, laid flat. A missing day is an open slot with a tick, never a bar of height zero. */
export function Sparkbars({ series, peak, color, unusual, label }: SparkbarsProps) {
  const width = Math.max(1, series.length)
  return (
    <svg viewBox={`0 0 ${width} 40`} preserveAspectRatio="none" className="h-16 w-full" role="img" aria-label={label}>
      {series.map((p, i) => {
        if (p.value === null) return <rect key={p.t} x={i + 0.15} y={39} width={0.7} height={1} fill="var(--color-alert)" />
        const h = Math.max(0.6, peak ? (p.value / peak) * 40 : 0)
        return <rect key={p.t} x={i + 0.15} y={40 - h} width={0.7} height={h} fill={unusual.has(p.t) ? 'var(--color-amber)' : color} />
      })}
    </svg>
  )
}
