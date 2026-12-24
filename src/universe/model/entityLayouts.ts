import { GOLDEN_ANGLE, TIMELINE_WIDTH, barHeight, ringAngle, timelineX, type Layout, type SystemPlacement, type Vec3 } from './layouts'
import type { SystemModel, UniverseModel } from './system'

interface Disc {
  x: number
  z: number
  r: number
}

/** Puts each disc at the free place nearest to the middle, walking outward along a spiral. `stretch` widens it, because screens are wide. */
export function pack(radii: number[], gap: number, reserved = 0, stretch = 1): Disc[] {
  const placed: Disc[] = reserved > 0 ? [{ x: 0, z: 0, r: reserved }] : []
  const discs = radii.map((r, i): Disc => {
    for (let step = 0; ; step++) {
      const distance = 0.24 * Math.sqrt(step) * Math.max(1, r)
      const angle = step * GOLDEN_ANGLE + i
      const x = Math.cos(angle) * distance * stretch
      const z = Math.sin(angle) * distance
      if (placed.every((p) => Math.hypot(p.x - x, p.z - z) >= p.r + r + gap)) {
        const disc = { x, z, r }
        placed.push(disc)
        return disc
      }
    }
  })
  return discs
}

const membersOf = (model: UniverseModel): number[][] => {
  const members: number[][] = model.hubs.map(() => [])
  model.systems.forEach((s, i) => members[s.entity!.hub]!.push(i))
  return members
}

/** A ring of bars around a small core. `tall` scales the bars to the size of the system. */
function place(system: SystemModel, center: Vec3, core: number, ring: number, label: Vec3, tall: number): SystemPlacement {
  const count = system.series.length
  return {
    center, core, ring, label, branches: [],
    bars: system.series.map((_, b) => {
      const a = ringAngle(b, count)
      return {
        position: [center[0] + Math.cos(a) * ring, center[1], center[2] + Math.sin(a) * ring],
        yaw: -a,
        height: barHeight(system, b) * tall,
        width: Math.min(0.07, ((ring * 6.1) / Math.max(1, count)) * 0.55),
      }
    }),
  }
}

/** Objects gather around their category, and larger categories take the middle. */
function constellation(model: UniverseModel): Layout {
  const ringOf = (i: number): number => 0.62 + model.systems[i]!.entity!.reach * 0.8
  const members = membersOf(model)
  const clusters = members.map((list) => {
    const discs = pack(list.map(ringOf), 0.75, 0.75)
    return { list, discs, radius: Math.max(1.4, ...discs.map((d) => Math.hypot(d.x, d.z) + d.r)) }
  })
  const centers = pack(clusters.map((c) => c.radius), 1.2, 0, 1.5)
  const systems: SystemPlacement[] = []
  const hubs: Vec3[] = []
  clusters.forEach(({ list, discs }, h) => {
    const { x, z } = centers[h]!
    const y = centers.length > 1 ? Math.sin(h * 2.1 + 0.6) * 1.1 : 0
    hubs.push([x, y + 1.7, z])
    list.forEach((index, i) => {
      const { entity } = model.systems[index]!
      const d = discs[i]!
      const lift = y + Math.sin(index * 1.7) * 0.3
      systems[index] = place(model.systems[index]!, [x + d.x, lift, z + d.z], 0.13 + entity!.size * 0.4, d.r, [x + d.x, lift - 0.35, z + d.z + d.r * 1.05], 0.42)
    })
  })
  // Brings the middle of what is drawn to the origin, where the camera looks.
  const extent = (axis: 0 | 2): [number, number] => [Math.min(...systems.map((s) => s.center[axis] - s.ring)), Math.max(...systems.map((s) => s.center[axis] + s.ring))]
  const [x0, x1] = extent(0)
  const [z0, z1] = extent(2)
  const shift = (v: Vec3): Vec3 => [v[0] - (x0 + x1) / 2, v[1], v[2] - (z0 + z1) / 2]
  return {
    systems: systems.map((s) => ({ ...s, center: shift(s.center), label: shift(s.label), bars: s.bars.map((b) => ({ ...b, position: shift(b.position) })) })),
    hubs: hubs.map(shift),
    half: [Math.max(6, ((x1 - x0) / 2) * 1.08 + 2.6), Math.max(4.2, ((z1 - z0) / 2) * 0.95 + 3.6)],
  }
}

/** One lane per category. An object stands at its start, and a line runs to its last activity. */
function timeline(model: UniverseModel): Layout {
  const systems: SystemPlacement[] = []
  const hubs: Vec3[] = []
  const lanes: number[] = []
  const STEP = 1.5
  let z = 0
  membersOf(model).forEach((list) => {
    const x = (i: number): number => timelineX(model, model.systems[i]!.entity!.span?.from ?? model.domain?.from ?? 0)
    const ends: number[] = []
    const rows = new Map<number, number>()
    for (const i of list.toSorted((a, b) => x(a) - x(b))) {
      let row = ends.findIndex((end) => x(i) - end > 1.5)
      if (row < 0) row = ends.length
      ends[row] = x(i)
      rows.set(i, row)
    }
    const depth = Math.max(1, ends.length) * STEP
    for (const i of list) {
      const { entity } = model.systems[i]!
      const at: Vec3 = [x(i), 0.12, z + rows.get(i)! * STEP]
      systems[i] = place(model.systems[i]!, at, 0.09 + entity!.size * 0.26, 0.24 + entity!.reach * 0.34, [at[0], 0, at[2] + 0.62], 0)
    }
    hubs.push([-TIMELINE_WIDTH / 2 - 2.2, 0.4, z + (depth - STEP) / 2])
    for (let r = 0; r < Math.max(1, ends.length); r++) lanes.push(z + r * STEP)
    z += depth + 0.9
  })
  const middle = (z - 0.9 - STEP) / 2
  const shift = (v: Vec3): Vec3 => [v[0], v[1], v[2] - middle]
  return {
    systems: systems.map((s) => ({ ...s, center: shift(s.center), label: shift(s.label), bars: s.bars.map((b) => ({ ...b, position: shift(b.position) })) })),
    hubs: hubs.map(shift),
    half: [25.5, Math.max(8, middle * 0.78 + 4)],
    axis: { back: -middle - 0.9, front: middle + 1.2, lanes: lanes.map((l) => l - middle) },
  }
}

/** Categories on the left, objects on the right, in an order that keeps the streams from crossing. */
function flow(model: UniverseModel): Layout {
  const members = membersOf(model)
  const STEP = 0.86
  const GAP = 0.55
  const height = model.systems.length * STEP + Math.max(0, members.length - 1) * GAP
  const systems: SystemPlacement[] = []
  let y = height / 2
  const hubs = members.map((list): Vec3 => {
    const top = y
    for (const i of list) {
      const { entity } = model.systems[i]!
      const center: Vec3 = [7, y - STEP / 2, 0]
      systems[i] = place(model.systems[i]!, center, 0.08 + entity!.size * 0.2, 0.17 + entity!.reach * 0.2, [7 + 0.2, center[1], 0], 0)
      y -= STEP
    }
    const middle = (top + y) / 2
    y -= GAP
    return [-9, middle, 0]
  })
  return { systems, hubs, half: [15, Math.max(7, height * 0.6 + 1.2)] }
}

export const entityLayouts = (model: UniverseModel): { constellation: Layout; timeline: Layout; flow: Layout } => ({
  constellation: constellation(model), timeline: timeline(model), flow: flow(model),
})
