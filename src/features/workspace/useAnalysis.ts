import { useMemo } from 'react'
import { DAY, groupBy, selectRows, timeExtent, timeSeries, total, type Filter, type Group, type SeriesPoint } from '../../data/query'
import { getColumn, type Column, type Dataset } from '../../data/types'
import type { DayRange } from '../../state/useStore'

export interface Dimension {
  column: Column
  groups: Group[]
  sum: number
}

export interface Analysis {
  extent: DayRange | null
  range: DayRange | null
  total: number | null
  /** Same length, immediately before. `null` when the dataset does not reach back that far. */
  previous: { range: DayRange; total: number | null; missing: number } | null
  series: SeriesPoint[]
  previousSeries: SeriesPoint[]
  missingDays: number
  dimensions: Dimension[]
  others: { column: Column; total: number | null; missing: number }[]
  rows: number
}

export type Selections = Record<string, string>

const inRange = (time: string, { from, to }: DayRange): Filter[] => [
  { column: time, op: 'gte', value: from },
  { column: time, op: 'lte', value: to + DAY - 1 },
]
const missing = (s: SeriesPoint[]): number => s.filter((p) => p.value === null).length

/** Everything the workspace shows, from one dataset, one range and the chosen categories. */
export function useAnalysis(dataset: Dataset, range: DayRange | null, selections: Selections): Analysis {
  return useMemo(() => {
    const { time, measure, branch, flow } = dataset.mapping
    const timeColumn = getColumn(dataset, time)
    const extent = timeColumn ? timeExtent(timeColumn) : null
    const active = range ?? extent
    const chosen: Filter[] = Object.entries(selections).map(([column, value]) => ({ column, op: 'eq', value }))
    const period = time && active ? inRange(time, active) : []
    const rows = selectRows(dataset, { filters: [...chosen, ...period] })

    let previous: Analysis['previous'] = null
    let previousSeries: SeriesPoint[] = []
    if (time && active && extent) {
      const length = active.to - active.from + DAY
      const before = { from: active.from - length, to: active.from - DAY }
      if (before.from >= extent.from) {
        const beforeRows = selectRows(dataset, { filters: [...chosen, ...inRange(time, before)] })
        previousSeries = timeSeries(dataset, beforeRows, time, measure, 'day', before)
        previous = { range: before, total: total(dataset, beforeRows, measure), missing: missing(previousSeries) }
      }
    }
    const series = time && active ? timeSeries(dataset, rows, time, measure, 'day', active) : []

    const order = [flow, branch]
    const categories = dataset.columns
      .filter((c) => c.type === 'text' || c.type === 'boolean')
      .filter((c) => order.includes(c.key) || new Set(c.values).size <= 40)
      .sort((a, b) => (order.indexOf(b.key) >= 0 ? 1 : 0) - (order.indexOf(a.key) >= 0 ? 1 : 0))
      .slice(0, 4)
    const dimensions = categories.map((column): Dimension => {
      // A list keeps its other rows visible after one is chosen, so its own choice does not filter it.
      const others = chosen.filter((f) => f.column !== column.key)
      const own = others.length === chosen.length ? rows : selectRows(dataset, { filters: [...others, ...period] })
      const groups = groupBy(dataset, own, { by: column.key, measure, how: measure ? 'sum' : 'count' })
      return { column, groups, sum: groups.reduce((a, g) => a + (g.value ?? 0), 0) }
    })
    const others = dataset.columns
      .filter((c) => c.type === 'number' && c.key !== measure)
      .slice(0, 4)
      .map((column) => ({
        column,
        total: total(dataset, rows, column.key),
        missing: rows.reduce((n, r) => n + (column.values[r] === null ? 1 : 0), 0),
      }))
    return { extent, range: active, total: total(dataset, rows, measure), previous, series, previousSeries, missingDays: missing(series), dimensions, others, rows: rows.length }
  }, [dataset, range, selections])
}
