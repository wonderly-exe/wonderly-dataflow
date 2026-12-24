import type { ImportIssue } from '../types'
import { ImportError, type RawTable } from './build'

type JsonRecord = Record<string, unknown>
const isRecord = (v: unknown): v is JsonRecord => typeof v === 'object' && v !== null && !Array.isArray(v)

function readJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch (cause) {
    const lines = text.split('\n').filter((l) => l.trim())
    if (lines.length > 1) {
      try {
        return lines.map((l) => JSON.parse(l) as unknown)
      } catch {
        // Not JSON Lines either: report the original problem.
      }
    }
    throw new ImportError(`This is not valid JSON. ${cause instanceof Error ? cause.message : ''}`.trim())
  }
}

function findRecords(value: unknown, issues: ImportIssue[]): unknown[] {
  if (Array.isArray(value)) return value
  if (isRecord(value)) {
    const lists = Object.entries(value).filter((e): e is [string, unknown[]] => Array.isArray(e[1]) && e[1].some(isRecord))
    const largest = lists.sort((a, b) => b[1].length - a[1].length)[0]
    if (largest) {
      const others = Object.keys(value).filter((k) => k !== largest[0])
      issues.push({
        level: 'info',
        code: 'nested-list',
        message: `Rows were read from the list "${largest[0]}".${others.length ? ` Not imported: ${others.slice(0, 6).join(', ')}.` : ''}`,
      })
      return largest[1]
    }
  }
  throw new ImportError('No list of records was found. DATAFLOW reads a JSON array of objects, or an object that contains one.')
}

function flatten(record: JsonRecord, prefix: string, out: Map<string, string | null>, onList: (path: string) => void): void {
  for (const [key, value] of Object.entries(record)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (isRecord(value)) flatten(value, path, out, onList)
    else if (Array.isArray(value)) {
      onList(path)
      out.set(path, JSON.stringify(value))
    } else out.set(path, value === null || value === undefined ? null : String(value))
  }
}

/** Follows a dotted path such as `data.items` or `1.rows` into the response. */
function follow(value: unknown, path: string): unknown {
  let at = value
  for (const step of path.split('.').filter(Boolean)) {
    at = Array.isArray(at) ? at[Number(step)] : isRecord(at) ? at[step] : undefined
    if (at === undefined) throw new ImportError(`The response has nothing at "${path}". Check the path to the records.`)
  }
  return at
}

export function parseJson(text: string, path = ''): RawTable {
  const issues: ImportIssue[] = []
  const items = findRecords(follow(readJson(text), path), issues)
  const headers = new Map<string, number>()
  const lists = new Set<string>()
  let skipped = 0

  const records: Map<string, string | null>[] = []
  for (const item of items) {
    if (!isRecord(item)) {
      skipped++
      continue
    }
    const flat = new Map<string, string | null>()
    flatten(item, '', flat, (p) => lists.add(p))
    for (const key of flat.keys()) if (!headers.has(key)) headers.set(key, headers.size)
    records.push(flat)
  }
  if (skipped > 0) {
    issues.push({ level: 'warning', code: 'not-records', message: 'Some items in the list are not objects, so they could not become rows.', count: skipped })
  }
  if (lists.size > 0) {
    issues.push({ level: 'info', code: 'list-values', message: `These fields hold lists, which are kept as text: ${[...lists].slice(0, 6).join(', ')}.` })
  }
  const names = [...headers.keys()]
  return { headers: names, rows: records.map((r) => names.map((n) => r.get(n) ?? null)), issues }
}
