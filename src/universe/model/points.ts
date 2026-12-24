import { truncate } from '../../data/query'
import { getColumn } from '../../data/types'
import { LANE_DEPTH, laneRadius, ringAngle, seeded, timelineRowZ, timelineX, type Layout, type LayoutName } from './layouts'
import { MISSING_LABEL, OTHER_LABEL, type SystemModel, type UniverseModel } from './system'

/** Enough for depth, and still light for integrated graphics. */
export const MAX_POINTS = 60_000

export interface PointBuffers {
  count: number
  /** Rows in all datasets. When this is above `count`, the scene says that it shows a sample. */
  rows: number
  table: Float32Array
  constellation: Float32Array
  timeline: Float32Array
  /** Start, middle and end of the path a row takes in the flow. */
  flowA: Float32Array
  flowB: Float32Array
  flowC: Float32Array
  /** Brightness (share of the largest row), phase, system index, bucket time in days. */
  info: Float32Array
  color: Float32Array
}

const rgb = (hex: string): [number, number, number] => {
  const v = parseInt(hex.slice(1), 16)
  // sRGB to linear, because the shader output is converted back.
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => (c / 255) ** 2.2) as [number, number, number]
}

/** One point per row, with its place in every layout. The GPU blends between them. */
export function buildPoints(model: UniverseModel, layouts: Record<LayoutName, Layout>): PointBuffers {
  const sizeOf = (s: SystemModel): number => s.entity?.events.length ?? s.dataset?.rowCount ?? 0
  const rows = model.systems.reduce((a, s) => a + sizeOf(s), 0)
  const stride = Math.max(1, Math.ceil(rows / MAX_POINTS))
  const count = model.systems.reduce((a, s) => a + Math.ceil(sizeOf(s) / stride), 0)
  const make = (size: number): Float32Array => new Float32Array(count * size)
  const out: PointBuffers = {
    count, rows, table: make(3), constellation: make(3), timeline: make(3),
    flowA: make(3), flowB: make(3), flowC: make(3), info: make(4), color: make(3),
  }
  const random = seeded(7)
  const spread = (): number => random() - 0.5
  const hubIndex = new Map(model.hubs.map((h, i) => [h.key, i]))
  const gridColumns = Math.max(1, Math.ceil(Math.sqrt(count * 1.9)))
  const gridRows = Math.ceil(count / gridColumns)
  const pitch = 40 / gridColumns

  let p = 0
  model.systems.forEach((system, s) => {
    const { dataset, entity } = system
    const size = sizeOf(system)
    if (!dataset || size === 0) return
    const { mapping } = dataset
    const time = getColumn(dataset, mapping.time)
    const measure = getColumn(dataset, mapping.measure)
    const branch = getColumn(dataset, mapping.branch)
    const flow = getColumn(dataset, mapping.flow)
    const branchIndex = new Map(system.branches.map((b, i) => [b.key, i]))
    const bucketIndex = new Map(system.series.map((b, i) => [b.t, i]))
    const largest = measure ? measure.values.reduce<number>((m, v) => (typeof v === 'number' && v > m ? v : m), 0) : 1
    const place = layouts.constellation.systems[s]!
    const flowPlace = layouts.flow.systems[s]!
    const linePlace = layouts.timeline.systems[s]!
    const rowZ = timelineRowZ(s, model.systems.length)
    const color = rgb(system.color)
    const lanes = Math.max(1, system.branches.length)

    for (let n = 0; n < size; n += stride) {
      const r = entity ? entity.events[n]! : n
      const i3 = p * 3
      const rawTime = time?.values[r]
      const bucket = typeof rawTime === 'number' ? truncate(rawTime, system.grain) : null
      const at = bucket === null ? undefined : bucketIndex.get(bucket)
      const branchKey = branch ? String(branch.values[r] ?? MISSING_LABEL) : ''
      const b = branchIndex.get(branchKey) ?? branchIndex.get(OTHER_LABEL) ?? 0
      const raw = measure?.values[r]
      const weight = measure ? (typeof raw === 'number' && largest > 0 ? Math.max(0, raw) / largest : 0) : entity ? 0.8 : 0.4

      // Table: a flat sheet, in file order.
      out.table.set([((p % gridColumns) - gridColumns / 2) * pitch, 0, (Math.floor(p / gridColumns) - gridRows / 2) * pitch], i3)

      // Constellation: angle is the date, distance is the branch. Rows with no date gather at the core.
      const angle = at === undefined ? random() * Math.PI * 2 : ringAngle(at, system.series.length) + (spread() * 5) / Math.max(20, system.series.length)
      const lane = at === undefined && time ? 0.24 : laneRadius(b, lanes)
      const radius = (lane + (spread() * 0.36) / lanes) * place.ring
      const lift = spread() * 0.16 * (1 + weight * 2)
      out.constellation.set([place.center[0] + Math.cos(angle) * radius, place.center[1] + lift, place.center[2] + Math.sin(angle) * radius], i3)

      // Timeline: x is the date, depth is the branch.
      const x = bucket === null ? timelineX(model, model.domain?.from ?? 0) - 1 : timelineX(model, bucket)
      if (entity) out.timeline.set([x + spread() * 0.1, 0.05 + random() * 0.3, linePlace.center[2] + spread() * 0.24], i3)
      else out.timeline.set([x + spread() * 0.16, 0.02 + weight * 0.35, rowZ + 0.5 + ((b + 0.5 + spread() * 0.62) / lanes) * LANE_DEPTH], i3)

      // Flow: from its source, through its project, to its page.
      const hub = entity ? entity.hub : flow ? hubIndex.get(String(flow.values[r] ?? MISSING_LABEL)) : undefined
      const start = hub === undefined ? flowPlace.center : layouts.flow.hubs[hub]!
      const end = flowPlace.branches[b] ?? flowPlace.center
      const wide = entity ? 0.32 : 0.75
      const jy = spread() * wide
      const jz = spread() * wide
      out.flowA.set([start[0], start[1] + jy * 0.7, jz], i3)
      out.flowB.set([flowPlace.center[0], flowPlace.center[1] + jy * 0.5, jz * 0.6], i3)
      out.flowC.set([end[0], end[1] + jy * 0.4, jz], i3)

      out.info.set([Math.sqrt(weight), random(), s, (bucket ?? 0) / 86_400_000], p * 4)
      out.color.set(color, i3)
      p++
    }
  })
  return out
}
