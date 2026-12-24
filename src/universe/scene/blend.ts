import type { Object3D } from 'three'
import { LAYOUTS, type Layout, type LayoutName, type Vec3 } from '../model/layouts'
import { morph } from './morph'

export type Layouts = Record<LayoutName, Layout>

/** The four places of one mark, in the order of the morph weights. */
export const placesOf = (layouts: Layouts, pick: (layout: Layout) => Vec3 | undefined): Vec3[] =>
  LAYOUTS.map((name) => pick(layouts[name]) ?? [0, 0, 0])

export function placeAt(object: Object3D, places: Vec3[]): void {
  let x = 0
  let y = 0
  let z = 0
  for (let i = 0; i < 4; i++) {
    const w = morph.eased[i]!
    const p = places[i]!
    x += p[0] * w
    y += p[1] * w
    z += p[2] * w
  }
  object.position.set(x, y, z)
}

export function blendNumber(values: number[]): number {
  let out = 0
  for (let i = 0; i < 4; i++) out += values[i]! * morph.eased[i]!
  return out
}
