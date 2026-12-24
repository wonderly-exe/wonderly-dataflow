import { mulberry32 } from '../../lib/random'
import { entityLayouts } from './entityLayouts'
import type { SystemModel, UniverseModel } from './system'

/** The order is the index used by the shader weights. */
export const LAYOUTS = ['table', 'constellation', 'timeline', 'flow'] as const
export type LayoutName = (typeof LAYOUTS)[number]
export type Vec3 = readonly [number, number, number]

export interface BarPlacement {
  position: Vec3
  yaw: number
  height: number
  width: number
}
export interface SystemPlacement {
  center: Vec3
  /** Core radius. Zero hides it. */
  core: number
  /** Ring radius. */
  ring: number
  label: Vec3
  bars: BarPlacement[]
  branches: Vec3[]
}
export interface Layout {
  systems: SystemPlacement[]
  hubs: Vec3[]
  /** Half of the width and height that show everything. Without it the camera uses its standard pose. */
  half?: [number, number]
  /** The ruler of the timeline: its near and far edge, and one baseline per lane. */
  axis?: { back: number; front: number; lanes: number[] }
}

export const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
export const TIMELINE_WIDTH = 34
const LANE_DEPTH = 2.6
const BAR_HEIGHT = 2.6

export const share = (value: number, max: number): number => (max > 0 ? value / max : 0)

/** Angle of a bucket on a ring. Time runs clockwise from the front, with a small opening between end and start. */
export const ringAngle = (index: number, count: number): number => Math.PI / 2 + ((index + 0.5) / Math.max(1, count)) * Math.PI * 1.94 + 0.09

/** Height of the bar for one bucket. A recorded zero keeps a sliver. A missing value has no bar at all. */
export function barHeight(system: SystemModel, index: number): number {
  const value = system.series[index]?.value ?? null
  return value === null ? 0 : Math.max(0.04, share(value, system.peak) * BAR_HEIGHT)
}

/** Lane radius of a branch inside the ring, as a share of the ring radius. */
export const laneRadius = (index: number, count: number): number => 0.4 + ((index + 0.5) / Math.max(1, count)) * 0.5

export const timelineX = (model: UniverseModel, t: number): number => {
  const { domain } = model
  if (!domain || domain.to === domain.from) return 0
  return ((t - domain.from) / (domain.to - domain.from) - 0.5) * TIMELINE_WIDTH
}

export const timelineRowZ = (index: number, count: number): number => (index - (count - 1) / 2) * 5.4

/** Total compared within the same measure only, because visits and euros share no scale. */
function relativeSize(system: SystemModel, model: UniverseModel): number {
  if (system.total === null) return 0.12
  const peers = model.systems.filter((s) => s.measureName === system.measureName && s.total !== null)
  return share(Math.max(0, system.total), Math.max(...peers.map((s) => s.total ?? 0)))
}

function constellation(model: UniverseModel): Layout {
  const n = model.systems.length
  const spread = Math.max(11.5, (n * 9.4) / (2 * Math.PI))
  const systems = model.systems.map((system, i): SystemPlacement => {
    const angle = (i / Math.max(1, n)) * Math.PI * 2 + 0.62
    const distance = n === 1 ? 0 : spread * (1 + 0.1 * Math.sin(i * 2.4))
    const y = n === 1 ? 0 : Math.sin(i * 2.1 + 0.6) * 1.9
    const center: Vec3 = [Math.cos(angle) * distance, y, Math.sin(angle) * distance]
    const size = Math.sqrt(relativeSize(system, model))
    const ring = 2.3 + size * 1.6
    const count = system.series.length
    return {
      center,
      core: 0.34 + size * 0.5,
      ring,
      label: [center[0], y - 0.9, center[2] + ring * 1.04],
      bars: system.series.map((_, b) => {
        const a = ringAngle(b, count)
        return {
          position: [center[0] + Math.cos(a) * ring, y, center[2] + Math.sin(a) * ring],
          yaw: -a,
          height: barHeight(system, b),
          width: Math.min(0.12, ((ring * 6.1) / Math.max(1, count)) * 0.55),
        }
      }),
      branches: system.branches.map((_, b) => {
        const r = laneRadius(b, system.branches.length) * ring
        const a = b * GOLDEN_ANGLE + i
        return [center[0] + Math.cos(a) * r, y + 0.1, center[2] + Math.sin(a) * r]
      }),
    }
  })
  const hubs = model.hubs.map((_, h): Vec3 => {
    const a = (h / Math.max(1, model.hubs.length)) * Math.PI * 2 + 0.2
    return [Math.cos(a) * 5.4, 1.2 + (h % 2) * 1.3, Math.sin(a) * 4.6]
  })
  return { systems, hubs }
}

function timeline(model: UniverseModel): Layout {
  const n = model.systems.length
  const systems = model.systems.map((system, i): SystemPlacement => {
    const z = timelineRowZ(i, n)
    const count = system.series.length
    return {
      center: [-TIMELINE_WIDTH / 2 - 1.6, 0.3, z],
      core: 0.3,
      ring: 0.6,
      label: [-TIMELINE_WIDTH / 2 - 4.6, 0.3, z],
      bars: system.series.map((point, b) => ({
        position: [timelineX(model, point.t), 0, z],
        yaw: 0,
        height: barHeight(system, b),
        width: Math.min(0.16, (TIMELINE_WIDTH / Math.max(1, count)) * 0.62),
      })),
      branches: system.branches.map((_, b) => [
        TIMELINE_WIDTH / 2 + 0.7, 0.1, z + 0.5 + ((b + 0.5) / system.branches.length) * LANE_DEPTH,
      ]),
    }
  })
  return {
    systems,
    hubs: model.hubs.map((_, h) => [0, 9, -6 - h]),
    axis: { back: timelineRowZ(0, n) - 0.6, front: timelineRowZ(n - 1, n) + 3.6, lanes: systems.map((_, i) => timelineRowZ(i, n)) },
  }
}

/** Spreads items over a column, each with room in proportion to its weight. */
function column(weights: number[], height: number): number[] {
  const floor = 0.5 / Math.max(1, weights.length)
  const sum = weights.reduce((a, w) => a + w + floor, 0) || 1
  let y = height / 2
  return weights.map((w) => {
    const room = ((w + floor) / sum) * height
    y -= room
    return y + room / 2
  })
}

function flow(model: UniverseModel): Layout {
  const connected = model.systems.filter((s) => s.dataset)
  const height = Math.max(15, connected.length * 4.6)
  const systemY = column(connected.map((s) => 0.5 + Math.sqrt(relativeSize(s, model))), height)
  const hubSum = model.hubs.reduce((a, h) => a + h.value, 0) || 1
  const hubY = column(model.hubs.map((h) => h.value / hubSum), height)
  const systems = model.systems.map((system, i): SystemPlacement => {
    const slot = connected.indexOf(system)
    // A project with no source takes no part in the flow, so it waits below it.
    const center: Vec3 = slot < 0 ? [(i % 3) * 3 - 3, -height / 2 - 2, 0] : [0, systemY[slot]!, 0]
    const size = Math.sqrt(relativeSize(system, model))
    const ring = 0.85 + size * 0.55
    const count = system.series.length
    const reach = (height / Math.max(1, connected.length)) * 0.82
    return {
      center,
      core: 0.22 + size * 0.24,
      ring,
      label: [center[0], center[1] - ring - 0.75, 0.4],
      bars: system.series.map((_, b) => {
        const a = ringAngle(b, count)
        return {
          position: [Math.cos(a) * ring, center[1], Math.sin(a) * ring],
          yaw: -a,
          height: barHeight(system, b) * 0.32,
          width: Math.min(0.05, (ring * 6.1 * 0.5) / Math.max(1, count)),
        }
      }),
      branches: system.branches.map((_, b) => [
        15, center[1] + (0.5 - (b + 0.5) / system.branches.length) * reach, 0,
      ]),
    }
  })
  return { systems, hubs: hubY.map((y) => [-15, y, 0]) }
}

/** The raw table. Projects are places without marks here: only the rows exist. */
function table(model: UniverseModel, origin: Layout): Layout {
  return {
    systems: origin.systems.map((s, i) => ({
      ...s,
      core: 0,
      ring: 0,
      bars: s.bars.map((b) => ({ ...b, position: [b.position[0], -6, b.position[2]], height: 0 })),
      branches: model.systems[i]!.branches.map(() => [s.center[0], -6, s.center[2]]),
    })),
    hubs: origin.hubs.map(([x, , z]) => [x, -6, z]),
  }
}

export function computeLayouts(model: UniverseModel): Record<LayoutName, Layout> {
  if (model.kind === 'entities') {
    const e = entityLayouts(model)
    return { table: table(model, e.constellation), ...e }
  }
  const c = constellation(model)
  return { table: table(model, c), constellation: c, timeline: timeline(model), flow: flow(model) }
}

export const seeded = (seed: number): (() => number) => mulberry32(seed)
export { LANE_DEPTH }
