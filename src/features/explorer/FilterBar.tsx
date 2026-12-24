import { Plus, Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { formatCell } from '../../data/format'
import type { Filter, FilterOp } from '../../data/query'
import { getColumn, type Cell, type Column, type Dataset } from '../../data/types'

const LABELS: Record<FilterOp, string> = {
  eq: 'is', neq: 'is not', contains: 'contains', gte: 'at least', lte: 'at most', missing: 'is missing', present: 'is not missing',
}
const OPS: Record<Column['type'], FilterOp[]> = {
  text: ['eq', 'neq', 'contains', 'missing', 'present'],
  number: ['gte', 'lte', 'eq', 'missing', 'present'],
  date: ['gte', 'lte', 'missing', 'present'],
  boolean: ['eq', 'missing', 'present'],
}
const DATE_LABELS: Partial<Record<FilterOp, string>> = { gte: 'from', lte: 'until' }
const opLabel = (op: FilterOp, column: Column): string => (column.type === 'date' && DATE_LABELS[op]) || LABELS[op]
const needsValue = (op: FilterOp): boolean => op !== 'missing' && op !== 'present'

function toCell(raw: string, column: Column, op: FilterOp): Cell {
  if (raw === '') return null
  if (column.type === 'number') return Number(raw)
  if (column.type === 'boolean') return raw === 'true'
  // "Until" includes the whole of that day.
  if (column.type === 'date') return Date.parse(`${raw}T00:00:00Z`) + (op === 'lte' ? 86_399_999 : 0)
  return raw
}

export function describeFilter(filter: Filter, dataset: Dataset): string {
  const column = getColumn(dataset, filter.column)
  if (!column) return ''
  const value = needsValue(filter.op) ? ` ${column.type === 'date' ? formatCell(filter.value ?? null, { ...column, dateOnly: true }) : String(filter.value)}` : ''
  return `${column.name} ${opLabel(filter.op, column)}${value}`
}

interface FilterBarProps {
  dataset: Dataset
  search: string
  onSearch: (text: string) => void
  filters: Filter[]
  onFilters: (filters: Filter[]) => void
  excludeDuplicates: boolean
  onExcludeDuplicates: (value: boolean) => void
}

export function FilterBar(props: FilterBarProps) {
  const { dataset, search, onSearch, filters, onFilters, excludeDuplicates, onExcludeDuplicates } = props
  const [key, setKey] = useState(dataset.columns[0]!.key)
  const column = getColumn(dataset, key) ?? dataset.columns[0]!
  const [op, setOp] = useState<FilterOp>(OPS[column.type][0]!)
  const [value, setValue] = useState('')
  const cell = toCell(value, column, op)
  const valid = !needsValue(op) || (cell !== null && !Number.isNaN(cell))
  const options = column.type === 'boolean' ? ['true', 'false'] : column.type === 'text' ? [...new Set(column.values)].filter((v) => v !== null).slice(0, 200).map(String) : []

  const add = (e: FormEvent): void => {
    e.preventDefault()
    if (!valid) return
    onFilters([...filters, needsValue(op) ? { column: key, op, value: cell } : { column: key, op }])
    setValue('')
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative w-full sm:w-52">
          <span className="sr-only">Search the rows</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" aria-hidden />
          <input id="row-search" type="search" className="field w-full pl-9" placeholder="Search the rows" value={search} onChange={(e) => onSearch(e.target.value)} />
        </label>
        <form onSubmit={add} className="flex flex-wrap items-center gap-2">
          <select
            id="filter-column" aria-label="Column to filter" className="field max-w-40" value={key}
            onChange={(e) => {
              setKey(e.target.value)
              setOp(OPS[getColumn(dataset, e.target.value)!.type][0]!)
              setValue('')
            }}
          >
            {dataset.columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
          <select id="filter-op" aria-label="Condition" className="field" value={op} onChange={(e) => setOp(e.target.value as FilterOp)}>
            {OPS[column.type].map((o) => <option key={o} value={o}>{opLabel(o, column)}</option>)}
          </select>
          {needsValue(op) && (
            <input
              id="filter-value" aria-label="Value" className="field w-36" list="filter-values" placeholder="Value"
              type={column.type === 'number' ? 'number' : column.type === 'date' ? 'date' : 'text'} step="any"
              value={value} onChange={(e) => setValue(e.target.value)}
            />
          )}
          <datalist id="filter-values">{options.map((o) => <option key={o} value={o} />)}</datalist>
          <button type="submit" className="btn" disabled={!valid}><Plus className="size-4" aria-hidden /> Add filter</button>
        </form>
        {dataset.report.duplicateRows.length > 0 && (
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input id="exclude-duplicates" type="checkbox" className="size-4 accent-[#58cdf5]" checked={excludeDuplicates} onChange={(e) => onExcludeDuplicates(e.target.checked)} />
            Leave out {dataset.report.duplicateRows.length.toLocaleString('en')} repeated
          </label>
        )}
      </div>
      {filters.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="Active filters">
          {filters.map((f, i) => (
            <li key={`${f.column}${f.op}${i}`}>
              <button type="button" className="btn min-h-8 px-3" onClick={() => onFilters(filters.filter((_, k) => k !== i))} aria-label={`Remove the filter ${describeFilter(f, dataset)}`}>
                {describeFilter(f, dataset)} <span aria-hidden className="text-mute">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
