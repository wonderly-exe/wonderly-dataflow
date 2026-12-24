export type ColumnType = 'number' | 'date' | 'boolean' | 'text'

/** Dates are stored as epoch milliseconds in UTC. `null` always means "missing", never zero. */
export type Cell = number | string | boolean | null

export interface Column {
  key: string
  name: string
  type: ColumnType
  values: Cell[]
  nulls: number
  /** Raw text of values that did not fit the column type, by row. They read as missing, but stay visible. */
  rejected: Record<number, string>
  /** For date columns: true when no value carries a time of day. */
  dateOnly?: boolean
}

export type IssueLevel = 'info' | 'warning' | 'error'

export interface ImportIssue {
  level: IssueLevel
  code: string
  message: string
  count?: number
  examples?: string[]
}

export interface ImportReport {
  issues: ImportIssue[]
  /** Row indexes that exactly repeat an earlier row. They are kept, and can be excluded in a query. */
  duplicateRows: number[]
}

/** `live` data came from an outside service in this visit or from its saved copy. */
export type Origin = 'demo' | 'import' | 'live'

export interface DatasetSource {
  kind: 'demo' | 'csv' | 'json' | 'rest' | 'public' | 'github'
  label: string
  importedAt: string
  bytes?: number
  /** Where to read it again. Present on datasets that came from an address. */
  request?: { connector: string; input: unknown }
}

/** Which column plays which part when a dataset becomes a system in the universe. */
export interface SemanticMapping {
  time: string | null
  /** `null` counts rows. */
  measure: string | null
  branch: string | null
  flow: string | null
}

export interface Dataset {
  id: string
  name: string
  origin: Origin
  source: DatasetSource
  columns: Column[]
  rowCount: number
  report: ImportReport
  mapping: SemanticMapping
}

export interface Project {
  id: string
  name: string
  origin: Origin
  /** `null` is a project with no data source: unknown, not zero. */
  datasetId: string | null
  description?: string
}

export const getColumn = (dataset: Dataset, key: string | null): Column | undefined =>
  key === null ? undefined : dataset.columns.find((c) => c.key === key)
