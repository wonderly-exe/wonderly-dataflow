import type { Cell, Column, ColumnType, Dataset, DatasetSource, ImportIssue, Origin, SemanticMapping } from './types'

/** One column of a source whose shape is known in advance. */
export interface Field<R> {
  key: string
  type: ColumnType
  read: (record: R) => Cell | undefined
  dateOnly?: boolean
}

interface Meta {
  id: string
  name: string
  origin: Origin
  source: DatasetSource
  mapping: SemanticMapping
  issues?: ImportIssue[]
}

/** ISO text to epoch milliseconds. Anything that is not a date reads as missing. */
export const isoToMs = (value: string | null | undefined): number | null => {
  const ms = value ? Date.parse(value) : NaN
  return Number.isNaN(ms) ? null : ms
}

/**
 * Turns the records of a known service into a dataset. Files are read by inference (`parse/build.ts`),
 * but a service states its types, and guessing would turn a repository called "2048" into a number.
 */
export function toDataset<R>(records: R[], fields: Field<R>[], { issues = [], ...meta }: Meta): Dataset {
  const columns = fields.map(({ key, type, read, dateOnly }): Column => {
    let nulls = 0
    const values = records.map((record) => {
      const cell = read(record) ?? null
      if (cell === null) nulls++
      return cell
    })
    return { key, name: key, type, values, nulls, rejected: {}, ...(type === 'date' ? { dateOnly: dateOnly ?? false } : {}) }
  })
  return { ...meta, columns, rowCount: records.length, report: { issues, duplicateRows: [] } }
}
