import { getColumn, type Cell, type Column, type Dataset } from './types'

export const DAY = 86_400_000

export type FilterOp = 'eq' | 'neq' | 'contains' | 'gte' | 'lte' | 'missing' | 'present'
export interface Filter {
  column: string
  op: FilterOp
  value?: Cell
}
export interface Query {
  filters?: Filter[]
  search?: string
  sort?: { column: string; direction: 'asc' | 'desc' }
  excludeDuplicates?: boolean
}

function matches(cell: Cell, filter: Filter): boolean {
  const { op, value = null } = filter
  if (op === 'missing') return cell === null
  if (op === 'present') return cell !== null
  if (op === 'neq') return cell !== value
  if (cell === null) return false
  switch (op) {
    case 'eq':
      return cell === value
    case 'contains':
      return String(cell).toLowerCase().includes(String(value ?? '').toLowerCase())
    case 'gte':
      return value !== null && cell >= value
    case 'lte':
      return value !== null && cell <= value
  }
}

/** Missing values sort last in both directions, so they never pose as the smallest value. */
function compareCells(a: Cell, b: Cell, direction: 1 | -1): number {
  if (a === null) return b === null ? 0 : 1
  if (b === null) return -1
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, undefined, { numeric: true }) * direction
  return (a < b ? -1 : a > b ? 1 : 0) * direction
}

/** Returns the indexes of the rows that match. The dataset itself is never changed. */
export function selectRows(dataset: Dataset, query: Query = {}): number[] {
  const filters = (query.filters ?? []).flatMap((filter) => {
    const column = getColumn(dataset, filter.column)
    return column ? [{ filter, column }] : []
  })
  const needle = query.search?.trim().toLowerCase()
  const textual = needle ? dataset.columns.filter((c) => c.type !== 'date') : []
  const duplicates = query.excludeDuplicates ? new Set(dataset.report.duplicateRows) : null

  const rows: number[] = []
  for (let r = 0; r < dataset.rowCount; r++) {
    if (duplicates?.has(r)) continue
    if (!filters.every(({ filter, column }) => matches(column.values[r] ?? null, filter))) continue
    if (needle && !textual.some((c) => String(c.values[r] ?? '').toLowerCase().includes(needle))) continue
    rows.push(r)
  }
  const sortColumn = query.sort && getColumn(dataset, query.sort.column)
  if (sortColumn) {
    const direction = query.sort?.direction === 'desc' ? -1 : 1
    rows.sort((a, b) => compareCells(sortColumn.values[a] ?? null, sortColumn.values[b] ?? null, direction) || a - b)
  }
  return rows
}

export type Aggregation = 'sum' | 'avg' | 'median' | 'min' | 'max' | 'count' | 'distinct'
export type Grain = 'day' | 'week' | 'month'

export interface Group {
  key: Cell
  /** `null` when the group has rows, but none with a value to aggregate. */
  value: number | null
  rows: number
}

function reduce(values: Cell[], rowCount: number, how: Aggregation): number | null {
  if (how === 'count') return rowCount
  const present = values.filter((v) => v !== null)
  if (how === 'distinct') return new Set(present).size
  const numbers = present.filter((v) => typeof v === 'number')
  if (numbers.length === 0) return null
  switch (how) {
    case 'sum':
      return numbers.reduce((a, b) => a + b, 0)
    case 'avg':
      return numbers.reduce((a, b) => a + b, 0) / numbers.length
    case 'min':
      return numbers.reduce((a, b) => Math.min(a, b))
    case 'max':
      return numbers.reduce((a, b) => Math.max(a, b))
    case 'median':
      return median(numbers)
  }
}

export function median(numbers: number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

export function truncate(ms: number, grain: Grain): number {
  if (grain === 'month') {
    const d = new Date(ms)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
  }
  const day = Math.floor(ms / DAY)
  // 1 January 1970 was a Thursday. Weeks start on Monday.
  return (grain === 'week' ? day - ((((day + 3) % 7) + 7) % 7) : day) * DAY
}

export const nextBucket = (ms: number, grain: Grain): number => {
  if (grain === 'month') {
    const d = new Date(ms)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
  }
  return ms + (grain === 'week' ? 7 : 1) * DAY
}

export interface GroupOptions {
  by: string
  measure: string | null
  how: Aggregation
  grain?: Grain
}

/** Groups in order of value (largest first), or in time order when grouping by a date. */
export function groupBy(dataset: Dataset, rows: number[], options: GroupOptions): Group[] {
  const by = getColumn(dataset, options.by)
  if (!by) return []
  const measure = getColumn(dataset, options.measure)
  const buckets = new Map<Cell, { values: Cell[]; rows: number }>()
  for (const r of rows) {
    let key = by.values[r] ?? null
    if (by.type === 'date' && typeof key === 'number') key = truncate(key, options.grain ?? 'day')
    let bucket = buckets.get(key)
    if (!bucket) buckets.set(key, (bucket = { values: [], rows: 0 }))
    bucket.rows++
    if (measure) bucket.values.push(measure.values[r] ?? null)
  }
  const groups = [...buckets].map(([key, b]) => ({ key, value: reduce(b.values, b.rows, options.how), rows: b.rows }))
  return by.type === 'date'
    ? groups.sort((a, b) => compareCells(a.key, b.key, 1))
    : groups.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity))
}

export function total(dataset: Dataset, rows: number[], measure: string | null, how: Aggregation = 'sum'): number | null {
  const column = getColumn(dataset, measure)
  return column ? reduce(rows.map((r) => column.values[r] ?? null), rows.length, how) : rows.length
}

export interface SeriesPoint {
  t: number
  /** `null` means no record exists for this bucket. A recorded zero is `0`. */
  value: number | null
}

/** A continuous series: buckets with no records are present and explicitly missing. */
export function timeSeries(
  dataset: Dataset,
  rows: number[],
  time: string,
  measure: string | null,
  grain: Grain,
  range?: { from: number; to: number },
): SeriesPoint[] {
  const groups = groupBy(dataset, rows, { by: time, measure, how: measure === null ? 'count' : 'sum', grain })
  const values = new Map(groups.filter((g) => typeof g.key === 'number').map((g) => [g.key as number, g.value]))
  if (values.size === 0 && !range) return []
  const keys = [...values.keys()]
  const from = truncate(range?.from ?? keys[0]!, grain)
  const to = range?.to ?? keys.at(-1)!
  const series: SeriesPoint[] = []
  for (let t = from; t <= to; t = nextBucket(t, grain)) series.push({ t, value: values.get(t) ?? null })
  return series
}

export function timeExtent(column: Column): { from: number; to: number } | null {
  let from = Infinity
  let to = -Infinity
  for (const v of column.values) {
    if (typeof v !== 'number') continue
    if (v < from) from = v
    if (v > to) to = v
  }
  return from === Infinity ? null : { from: truncate(from, 'day'), to: truncate(to, 'day') }
}

/** Keeps long histories readable, and the number of marks bounded. */
export const grainFor = (from: number, to: number, maxBuckets = 200): Grain => {
  const days = (to - from) / DAY + 1
  return days <= maxBuckets ? 'day' : days / 7 <= maxBuckets ? 'week' : 'month'
}
