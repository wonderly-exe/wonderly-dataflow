import type { Cell, Column, ColumnType, Dataset, DatasetSource, ImportIssue, Origin } from '../types'
import { suggestMapping } from '../mapping'
import { detectDateOrder, isNullToken, parseBoolean, parseDate, parseNumber } from './values'

export const MAX_ROWS = 500_000
export const MAX_BYTES = 50 * 1024 * 1024
/** A column takes a type when at least this share of its present values fits it. */
const TYPE_THRESHOLD = 0.9
const MAX_EXAMPLES = 5

export class ImportError extends Error {}

export interface RawTable {
  headers: string[]
  /** Text per row and column. `null` is an absent value. */
  rows: (string | null)[][]
  issues: ImportIssue[]
}

const looksLikeDateName = (name: string): boolean => /date|day|time|تاريخ|يوم/i.test(name)

function buildColumn(name: string, key: string, raw: (string | null)[], issues: ImportIssue[]): Column {
  const present: string[] = []
  for (const v of raw) if (v !== null && !isNullToken(v)) present.push(v)

  const { order, certain, relevant } = detectDateOrder(present)
  const compact = looksLikeDateName(name)
  const fits = (test: (v: string) => boolean): boolean => {
    if (present.length === 0) return false
    const allowedMisses = Math.floor(present.length * (1 - TYPE_THRESHOLD))
    let misses = 0
    for (const v of present) if (!test(v) && ++misses > allowedMisses) return false
    return true
  }

  let type: ColumnType = 'text'
  // Dates go first, so that a compact 20261224 in a "date" column is not read as a number.
  if (fits((v) => parseDate(v, order, compact) !== null)) type = 'date'
  else if (fits((v) => parseNumber(v) !== null)) type = 'number'
  else if (fits((v) => parseBoolean(v) !== null)) type = 'boolean'

  const rejected: Record<number, string> = {}
  const examples: string[] = []
  let nulls = 0
  let rejectedCount = 0
  let withTime = 0
  let withoutZone = 0

  const values = raw.map((v, row): Cell => {
    if (v === null || isNullToken(v)) {
      nulls++
      return null
    }
    let cell: Cell = null
    if (type === 'text') cell = v.trim()
    else if (type === 'number') cell = parseNumber(v)
    else if (type === 'boolean') cell = parseBoolean(v)
    else {
      const parsed = parseDate(v, order, compact)
      if (parsed) {
        cell = parsed.ms
        if (parsed.hasTime) withTime++
        if (parsed.hasTime && !parsed.hasZone) withoutZone++
      }
    }
    if (cell === null) {
      nulls++
      rejectedCount++
      rejected[row] = v
      if (examples.length < MAX_EXAMPLES) examples.push(`row ${row + 1}: "${v.slice(0, 40)}"`)
    }
    return cell
  })

  if (rejectedCount > 0) {
    issues.push({
      level: 'warning',
      code: 'type-mismatch',
      message: `"${name}" is a ${type} column, and some values are not valid. They count as missing and stay visible in the table.`,
      count: rejectedCount,
      examples,
    })
  }
  if (type === 'date' && relevant && !certain) {
    issues.push({
      level: 'warning',
      code: 'ambiguous-date',
      message: `Dates in "${name}" could be day-first or month-first. They were read as day/month/year.`,
    })
  }
  if (type === 'date' && withoutZone > 0) {
    issues.push({
      level: 'info',
      code: 'no-time-zone',
      message: `Times in "${name}" have no time zone. They are kept as written and grouped by their own calendar day.`,
      count: withoutZone,
    })
  } else if (type === 'date' && withTime > 0) {
    issues.push({
      level: 'info',
      code: 'utc-days',
      message: `Times in "${name}" carry a time zone. They are grouped by UTC day.`,
    })
  }
  if (present.length === 0) {
    issues.push({ level: 'warning', code: 'empty-column', message: `"${name}" has no values.` })
  }
  return { key, name, type, values, nulls, rejected, ...(type === 'date' ? { dateOnly: withTime === 0 } : {}) }
}

function normalizeHeaders(headers: string[], issues: ImportIssue[]): string[] {
  const seen = new Map<string, number>()
  return headers.map((header, i) => {
    let name = header.replace(/^\uFEFF/, '').trim()
    if (!name) {
      name = `Column ${i + 1}`
      issues.push({ level: 'info', code: 'unnamed-column', message: `Column ${i + 1} has no name. It is shown as "${name}".` })
    }
    const count = seen.get(name) ?? 0
    seen.set(name, count + 1)
    if (count > 0) {
      const renamed = `${name} (${count + 1})`
      issues.push({ level: 'info', code: 'duplicate-column', message: `The name "${name}" is used more than once. One became "${renamed}".` })
      return renamed
    }
    return name
  })
}

function findDuplicates(rows: (string | null)[][]): number[] {
  const seen = new Set<string>()
  const duplicates: number[] = []
  rows.forEach((row, i) => {
    const signature = JSON.stringify(row)
    if (seen.has(signature)) duplicates.push(i)
    else seen.add(signature)
  })
  return duplicates
}

export function buildDataset(
  table: RawTable,
  meta: { id: string; name: string; origin: Origin; source: DatasetSource },
): Dataset {
  if (table.headers.length === 0) throw new ImportError('The file has no columns.')
  if (table.rows.length === 0) throw new ImportError('The file has column names but no rows.')
  if (table.rows.length > MAX_ROWS) {
    throw new ImportError(
      `The file has ${table.rows.length.toLocaleString('en')} rows. The limit is ${MAX_ROWS.toLocaleString('en')}. Split it and import the parts.`,
    )
  }
  const issues = [...table.issues]
  const names = normalizeHeaders(table.headers, issues)
  const columns = names.map((name, c) =>
    buildColumn(name, `c${c}`, table.rows.map((row) => row[c] ?? null), issues),
  )
  const duplicateRows = findDuplicates(table.rows)
  if (duplicateRows.length > 0) {
    issues.push({
      level: 'warning',
      code: 'duplicate-rows',
      message: 'Some rows exactly repeat an earlier row. They are kept. You can exclude them in the explorer.',
      count: duplicateRows.length,
      examples: duplicateRows.slice(0, MAX_EXAMPLES).map((r) => `row ${r + 1}`),
    })
  }
  return {
    ...meta,
    columns,
    rowCount: table.rows.length,
    report: { issues, duplicateRows },
    mapping: suggestMapping(columns),
  }
}
