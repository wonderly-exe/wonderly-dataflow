import { ArrowDown, ArrowUp } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { formatCell, formatCompact, formatDay } from '../../data/format'
import type { Column, Dataset } from '../../data/types'

const ROW = 36
const OVERSCAN = 8
const COLUMN_WIDTH = 146

export interface Sort {
  column: string
  direction: 'asc' | 'desc'
}

function summarize(column: Column): string {
  if (column.type === 'number' || column.type === 'date') {
    let min = Infinity
    let max = -Infinity
    for (const v of column.values) {
      if (typeof v !== 'number') continue
      if (v < min) min = v
      if (v > max) max = v
    }
    if (min === Infinity) return 'No values'
    return column.type === 'date' ? `${formatDay(min)} to ${formatDay(max)}` : `${formatCompact(min)} to ${formatCompact(max)}`
  }
  const distinct = new Set(column.values.filter((v) => v !== null)).size
  return `${formatCompact(distinct)} different`
}

interface DataTableProps {
  dataset: Dataset
  rows: number[]
  sort: Sort | undefined
  onSort: (sort: Sort | undefined) => void
}

/** Draws only the rows in view, so half a million rows scroll like fifty. */
export function DataTable({ dataset, rows, sort, onSort }: DataTableProps) {
  const [view, setView] = useState({ top: 0, height: 600 })
  const box = useRef<HTMLDivElement>(null)
  const summaries = useMemo(() => dataset.columns.map(summarize), [dataset])
  const first = Math.max(0, Math.floor(view.top / ROW) - OVERSCAN)
  const visible = rows.slice(first, first + Math.ceil(view.height / ROW) + OVERSCAN * 2)
  const grid = { gridTemplateColumns: `4.5rem repeat(${dataset.columns.length}, minmax(${COLUMN_WIDTH}px, 1fr))` }

  const cycle = (key: string): void => {
    if (sort?.column !== key) onSort({ column: key, direction: 'asc' })
    else onSort(sort.direction === 'asc' ? { column: key, direction: 'desc' } : undefined)
  }
  return (
    <div
      ref={box}
      tabIndex={0}
      role="table"
      aria-label={dataset.name}
      aria-rowcount={rows.length + 1}
      onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })}
      className="h-full min-h-0 overflow-auto rounded-xl border border-line bg-surface"
    >
      <div style={{ minWidth: 72 + dataset.columns.length * COLUMN_WIDTH }}>
        <div role="row" className="sticky top-0 z-10 grid border-b border-line bg-raised" style={grid}>
          <span role="columnheader" className="px-3 py-2.5 text-sm text-mute">Row</span>
          {dataset.columns.map((c, i) => (
            <div key={c.key} role="columnheader" aria-sort={sort?.column === c.key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" onClick={() => cycle(c.key)} className="block w-full px-3 py-2 text-left hover:bg-line">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <span className="truncate">{c.name}</span>
                  {sort?.column === c.key && (sort.direction === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />)}
                </span>
                <span className="block truncate text-xs text-mute">{c.type}, {summaries[i]}</span>
                <span className={`block text-xs ${c.nulls ? 'text-alert' : 'text-mute'}`}>{c.nulls ? `${c.nulls.toLocaleString('en')} missing` : 'Complete'}</span>
              </button>
            </div>
          ))}
        </div>
        <div className="relative" style={{ height: rows.length * ROW }}>
          {visible.map((r, i) => (
            <div key={r} role="row" aria-rowindex={first + i + 2} className="absolute inset-x-0 grid items-center border-b border-line/60 text-sm hover:bg-raised" style={{ ...grid, height: ROW, top: (first + i) * ROW }}>
              <span role="rowheader" className="px-3 text-mute tabular-nums">{r + 1}</span>
              {dataset.columns.map((c) => {
                const cell = c.values[r] ?? null
                const rejected = c.rejected[r]
                return (
                  <span key={c.key} role="cell" className={`truncate px-3 ${c.type === 'number' ? 'text-right tabular-nums' : ''}`}>
                    {cell !== null ? formatCell(cell, c) : rejected !== undefined ? (
                      <span className="text-alert line-through" title="Not valid for this column, so it counts as missing">{rejected}</span>
                    ) : (
                      <span className="text-mute italic">missing</span>
                    )}
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      {rows.length === 0 && <p className="px-3 py-6 text-soft">No row matches these filters.</p>}
    </div>
  )
}
