import { formatNumber, formatPercent } from '../data/format'

export interface RankedItem {
  key: string
  /** `null` when the rows exist but none has a value. */
  value: number | null
}
interface RankedBarsProps {
  items: RankedItem[]
  total: number
  selected?: string | null
  onSelect?: (key: string | null) => void
}

/** Exact values beside thin bars. Choosing a row filters everything else around it. */
export function RankedBars({ items, total, selected = null, onSelect }: RankedBarsProps) {
  const max = Math.max(...items.map((i) => i.value ?? 0), 1e-9)
  return (
    <ul className="grid gap-0.5">
      {items.map((item) => {
        const active = selected === item.key
        const content = (
          <>
            <span className="col-start-1 truncate text-left" title={item.key}>{item.key}</span>
            <span className="tabular-nums">{item.value === null ? 'no data' : formatNumber(item.value)}</span>
            <span className="w-13 text-right text-mute tabular-nums">{total && item.value !== null ? formatPercent(item.value / total) : ''}</span>
            <span className="col-span-3 h-1.5">
              <span
                className={`block h-full rounded-r-[4px] ${selected && !active ? 'bg-line' : 'bg-[#38a3dc]'}`}
                style={{ width: item.value === null ? 0 : `${Math.max(0.5, (item.value / max) * 100)}%` }}
              />
            </span>
          </>
        )
        const layout = 'grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 text-sm'
        return (
          <li key={item.key}>
            {onSelect ? (
              <button type="button" aria-pressed={active} onClick={() => onSelect(active ? null : item.key)} className={`${layout} hover:bg-raised aria-pressed:bg-raised`}>
                {content}
              </button>
            ) : (
              <div className={layout}>{content}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
