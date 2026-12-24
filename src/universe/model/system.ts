import { findAnomalies } from '../../data/insights'
import { grainFor, groupBy, selectRows, timeExtent, timeSeries, total, type Grain, type SeriesPoint } from '../../data/query'
import { getColumn, type Dataset, type Origin, type Project } from '../../data/types'

export interface Category {
  key: string
  value: number
  /** True when no row of this category has a value. It is drawn small and stated as "no data". */
  missing?: boolean
}

/** One project, reduced to what the universe draws. Every number comes from the query engine. */
export interface SystemModel {
  id: string
  name: string
  description: string
  origin: Origin
  dataset: Dataset | null
  color: string
  measureName: string
  branchName: string | null
  flowName: string | null
  total: number | null
  grain: Grain
  series: SeriesPoint[]
  unusual: Set<number>
  peak: number
  branches: Category[]
  flows: Category[]
}

export const MISSING_LABEL = '(missing)'
export const OTHER_LABEL = 'Everything else'
const MAX_CATEGORIES = 7

/**
 * Hue alone cannot separate four blues for every reader, so these also step in lightness, and every
 * system carries its name. Color groups marks. It never identifies a project by itself.
 */
const COLORS = ['#58cdf5', '#4c74ff', '#a78bff', '#cfe0ff', '#38a3c7', '#7d6bf0', '#8fb4ff', '#b9a6ff']
const UNKNOWN_COLOR = '#7683a6'

function categories(dataset: Dataset, rows: number[], by: string | null, measure: string | null): Category[] {
  if (!by) return []
  const groups = groupBy(dataset, rows, { by, measure, how: measure ? 'sum' : 'count' }).map((g) => ({
    key: g.key === null ? MISSING_LABEL : String(g.key),
    value: Math.max(0, g.value ?? 0),
    ...(g.value === null ? { missing: true } : {}),
  }))
  if (groups.length <= MAX_CATEGORIES) return groups
  const rest = groups.slice(MAX_CATEGORIES - 1).reduce((a, g) => a + g.value, 0)
  return [...groups.slice(0, MAX_CATEGORIES - 1), { key: OTHER_LABEL, value: rest }]
}

export function buildSystem(project: Project, dataset: Dataset | null, index: number): SystemModel {
  const base = { id: project.id, name: project.name, description: project.description ?? '', origin: project.origin }
  if (!dataset) {
    return {
      ...base, dataset: null, color: UNKNOWN_COLOR, measureName: '', branchName: null, flowName: null,
      total: null, grain: 'day', series: [], unusual: new Set(), peak: 0, branches: [], flows: [],
    }
  }
  const { time, measure, branch, flow } = dataset.mapping
  const rows = selectRows(dataset)
  const timeColumn = getColumn(dataset, time)
  const extent = timeColumn && timeExtent(timeColumn)
  const grain = extent ? grainFor(extent.from, extent.to) : 'day'
  const series = time && extent ? timeSeries(dataset, rows, time, measure, grain) : []
  return {
    ...base,
    dataset,
    color: COLORS[index % COLORS.length]!,
    measureName: getColumn(dataset, measure)?.name ?? 'rows',
    branchName: getColumn(dataset, branch)?.name ?? null,
    flowName: getColumn(dataset, flow)?.name ?? null,
    total: total(dataset, rows, measure),
    grain,
    series,
    unusual: new Set(grain === 'day' ? findAnomalies(series).map((a) => a.t) : []),
    peak: series.reduce((max, p) => Math.max(max, p.value ?? 0), 0),
    branches: categories(dataset, rows, branch, measure),
    flows: categories(dataset, rows, flow, measure),
  }
}

export interface Hub {
  key: string
  value: number
}

export interface UniverseModel {
  systems: SystemModel[]
  hubs: Hub[]
  /** Time domain shared by every system, for the timeline. */
  domain: { from: number; to: number } | null
}

const MAX_HUBS = 9

export function buildUniverse(projects: Project[], datasets: Dataset[]): UniverseModel {
  const byId = new Map(datasets.map((d) => [d.id, d]))
  let connected = 0
  const systems = projects.map((p) => {
    const dataset = p.datasetId ? (byId.get(p.datasetId) ?? null) : null
    return buildSystem(p, dataset, dataset ? connected++ : 0)
  })
  const hubTotals = new Map<string, number>()
  let from = Infinity
  let to = -Infinity
  for (const system of systems) {
    // Shares, not raw values: a hub's size must not mix "visits" with "euros".
    const sum = system.flows.reduce((a, f) => a + f.value, 0)
    for (const f of system.flows) hubTotals.set(f.key, (hubTotals.get(f.key) ?? 0) + (sum ? f.value / sum : 0))
    if (system.series.length) {
      from = Math.min(from, system.series[0]!.t)
      to = Math.max(to, system.series.at(-1)!.t)
    }
  }
  const hubs = [...hubTotals].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value).slice(0, MAX_HUBS)
  return { systems, hubs, domain: from <= to ? { from, to } : null }
}
