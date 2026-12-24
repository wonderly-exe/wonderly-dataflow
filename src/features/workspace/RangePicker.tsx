import { toIsoDay } from '../../data/format'
import { DAY } from '../../data/query'
import type { DayRange } from '../../state/useStore'

const PRESETS = [30, 90]

interface RangePickerProps {
  extent: DayRange
  value: DayRange
  onChange: (range: DayRange | null) => void
}

export function RangePicker({ extent, value, onChange }: RangePickerProps) {
  const length = Math.round((value.to - value.from) / DAY) + 1
  const full = value.from === extent.from && value.to === extent.to
  const available = Math.round((extent.to - extent.from) / DAY) + 1
  const pick = (edge: 'from' | 'to', iso: string): void => {
    const t = Date.parse(`${iso}T00:00:00Z`)
    if (Number.isNaN(t)) return
    const clamped = Math.min(extent.to, Math.max(extent.from, t))
    onChange(edge === 'from' ? { from: clamped, to: Math.max(clamped, value.to) } : { from: Math.min(clamped, value.from), to: clamped })
  }
  const preset = 'min-h-9 rounded-[7px] px-3 text-sm font-medium text-soft hover:text-ink aria-pressed:bg-line aria-pressed:text-ink'
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date range">
      <div className="flex gap-1 rounded-[11px] border border-line bg-space p-1">
        {PRESETS.filter((d) => d < available).map((days) => (
          <button
            key={days} type="button" className={preset}
            aria-pressed={!full && length === days && value.to === extent.to}
            onClick={() => onChange({ from: extent.to - (days - 1) * DAY, to: extent.to })}
          >
            {days} days
          </button>
        ))}
        <button type="button" className={preset} aria-pressed={full} onClick={() => onChange(null)}>All</button>
      </div>
      <input id="range-from" type="date" aria-label="From" className="field" value={toIsoDay(value.from)} min={toIsoDay(extent.from)} max={toIsoDay(extent.to)} onChange={(e) => pick('from', e.target.value)} />
      <input id="range-to" type="date" aria-label="To" className="field" value={toIsoDay(value.to)} min={toIsoDay(extent.from)} max={toIsoDay(extent.to)} onChange={(e) => pick('to', e.target.value)} />
    </div>
  )
}
