import type { EntityDetail, Snapshot } from '../../data/sources/adapter'
import { formatCompact, formatDay } from '../../data/format'
import { DAY, grainFor, timeSeries } from '../../data/query'
import { getColumn, type Cell, type Column, type Dataset } from '../../data/types'
import { COLORS, type Hub, type SystemModel, type UniverseModel } from './system'

/** Enough to explore, and still light and readable. The rest stays in the Explorer, and the scene says so. */
export const MAX_ENTITIES = 36
const MAX_HUBS = 8
const PROMINENT = 18
const MAX_BUCKETS = 60
const OTHER_COLOR = '#6f7da3'

export interface EntityOptions {
  /** Which objects come first when there are more than fit. */
  order: 'size' | 'recent'
  includeSecondary: boolean
}

export interface EntityUniverse extends UniverseModel {
  /** Objects that match the options, of which the scene shows the first `systems.length`. */
  matching: number
  secondaryCount: number
  /** Every size is zero, so the cores cannot tell the objects apart. */
  sizeless: boolean
}

const textAt = (column: Column | undefined, row: number): string | null => {
  const cell: Cell = column?.values[row] ?? null
  return cell === null ? null : String(cell)
}
const numberAt = (column: Column | undefined, row: number): number | null => {
  const cell = column?.values[row]
  return typeof cell === 'number' ? cell : null
}

const short = (value: number | null, [one, many]: [string, string]): string => (value === null ? 'No data' : `${formatCompact(value)} ${value === 1 ? one : many}`)

/** Stars and forks span many orders of magnitude, so both sizes follow a logarithm. */
const logShare = (value: number | null, max: number): number => (value === null || max <= 0 ? 0 : Math.log1p(Math.max(0, value)) / Math.log1p(max))

interface Activity {
  dataset: Dataset
  time: Column
  rowsOf: Map<string, number[]>
  from: number
  to: number
}

/** Groups the events by object, and finds the window that the loaded events cover. */
function readActivity(snapshot: Snapshot, datasets: Map<string, Dataset>): Activity | null {
  const spec = snapshot.view.events
  const dataset = spec && datasets.get(spec.dataset)
  const time = dataset && getColumn(dataset, spec.time)
  const owner = dataset && getColumn(dataset, spec.entity)
  if (!dataset || !time || !owner) return null
  const rowsOf = new Map<string, number[]>()
  let from = Infinity
  for (let r = 0; r < dataset.rowCount; r++) {
    const t = numberAt(time, r)
    if (t !== null) from = Math.min(from, t)
    const key = textAt(owner, r)
    if (key === null) continue
    const rows = rowsOf.get(key)
    if (rows) rows.push(r)
    else rowsOf.set(key, [r])
  }
  if (from === Infinity) return null
  return { dataset, time, rowsOf, from, to: Math.max(from, snapshot.fetchedAt) }
}

/**
 * Turns a snapshot into a universe in which every row is a system. It reads the columns that the
 * connector named in its view, and knows nothing about the service behind them.
 */
export function buildEntityUniverse(snapshot: Snapshot, options: EntityOptions, details: ReadonlyMap<string, EntityDetail> = new Map()): EntityUniverse {
  const { view } = snapshot
  const datasets = new Map(snapshot.datasets.map((d) => [d.id, d]))
  const empty = { key: snapshot.id, kind: 'entities' as const, hubNoun: view.nouns.category[0], systems: [], hubs: [], domain: null, matching: 0, secondaryCount: 0, sizeless: false }
  const table = datasets.get(view.entities)
  if (!table || table.rowCount === 0) return empty
  const column = (key: string): Column | undefined => getColumn(table, key)
  const [key, label, category, size, reach, start, end, description, secondary] =
    [view.key, view.label, view.category, view.size, view.reach, view.start, view.end, view.description, view.secondary.column].map(column)

  const all = Array.from({ length: table.rowCount }, (_, r) => r)
  const primary = all.filter((r) => secondary?.values[r] !== true)
  // An account that only has forks would otherwise look empty.
  const pool = options.includeSecondary || primary.length === 0 ? all : primary
  const rank = options.order === 'size' ? size : end
  const byRank = (a: number, b: number): number => (numberAt(rank, b) ?? -Infinity) - (numberAt(rank, a) ?? -Infinity) || a - b
  const shown = pool.toSorted(byRank).slice(0, MAX_ENTITIES)

  const categoryOf = (row: number): string => textAt(category, row) ?? view.categoryMissing
  const members = new Map<string, number[]>()
  for (const row of shown) members.set(categoryOf(row), [...(members.get(categoryOf(row)) ?? []), row])
  const ranked = [...members].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
  const kept = ranked.length <= MAX_HUBS ? ranked : ranked.slice(0, MAX_HUBS - 1)
  const restCount = shown.length - kept.reduce((a, [, rows]) => a + rows.length, 0)
  const [one, many] = view.nouns.entity
  const hubs: Hub[] = [...kept.map(([name, rows]) => [name, rows.length] as const), ...(restCount ? [[`Other ${view.nouns.category[1]}`, restCount] as const] : [])].map(([name, count], i) => ({
    key: name, value: count, detail: `${count} ${count === 1 ? one : many}`,
    color: name === view.categoryMissing || i >= kept.length ? OTHER_COLOR : COLORS[i % COLORS.length]!,
  }))
  const hubOf = new Map(kept.map(([name], i) => [name, i]))

  const activity = readActivity(snapshot, datasets)
  const grain = activity ? grainFor(activity.from, activity.to, MAX_BUCKETS) : 'day'
  const maxSize = Math.max(0, ...shown.map((r) => numberAt(size, r) ?? 0))
  const maxReach = Math.max(0, ...shown.map((r) => numberAt(reach, r) ?? 0))
  const now = snapshot.fetchedAt

  const lastOf = (row: number): string => {
    const t = numberAt(end, row)
    return t === null ? '' : `${view.nouns.end} ${formatDay(t)}`
  }
  const systems = shown.map((row, i): SystemModel => {
    const id = textAt(key, row) ?? String(row)
    const events = activity?.rowsOf.get(id) ?? []
    const hub = hubOf.get(categoryOf(row)) ?? hubs.length - 1
    const from = numberAt(start, row)
    const shares = details.get(id)?.shares?.items
    const linked = shares?.filter((s) => hubOf.has(s.key) && s.value > 0) ?? []
    return {
      id,
      name: textAt(label, row) ?? id,
      description: textAt(description, row) ?? '',
      origin: table.origin,
      dataset: activity?.dataset ?? table,
      color: hubs[hub]!.color!,
      measureName: view.nouns.size[1],
      branchName: null,
      flowName: view.category,
      total: numberAt(size, row),
      grain,
      // The whole window was read, so a bucket without an event is a counted zero and not a gap.
      series: activity
        ? timeSeries(activity.dataset, events, view.events!.time, null, grain, { from: activity.from, to: activity.to }).map((p) => ({ t: p.t, value: p.value ?? 0 }))
        : [],
      unusual: new Set(),
      peak: 0,
      branches: [],
      // One link to the main category, until the detail tells how the object is really made up.
      flows: linked.length ? linked : [{ key: hubs[hub]!.key, value: 1 }],
      entity: {
        row, events, hub,
        size: logShare(numberAt(size, row), maxSize),
        reach: logShare(numberAt(reach, row), maxReach),
        reachValue: numberAt(reach, row),
        span: from === null ? null : { from, to: Math.max(from, numberAt(end, row) ?? from) },
        eventNoun: view.nouns.event,
        // Where nothing has a size, repeating "0 stars" everywhere would say nothing.
        caption: maxSize > 0 ? short(numberAt(size, row), view.nouns.size) : lastOf(row),
        prominent: i < PROMINENT,
      },
    }
  })
  // One scale for all, so that heights compare across objects.
  const peak = Math.max(0, ...systems.flatMap((s) => s.series.map((p) => p.value ?? 0)))
  for (const s of systems) s.peak = peak

  const starts = systems.flatMap((s) => (s.entity!.span ? [s.entity!.span.from] : []))
  const first = Math.min(...starts, activity?.from ?? Infinity)
  return {
    ...empty,
    systems,
    hubs,
    domain: Number.isFinite(first) ? { from: first, to: Math.max(now, first + DAY) } : null,
    matching: pool.length,
    sizeless: maxSize === 0,
    secondaryCount: all.length - primary.length,
  }
}
