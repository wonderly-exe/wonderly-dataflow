import { LAYOUTS, type LayoutName } from '../model/layouts'

/**
 * The blend between layouts, shared by everything in the scene. It lives outside React because it
 * changes every frame. Weights can be redirected mid-way, so a morph never has to finish first.
 */
const DURATION = 1.7

class Morph {
  /** Linear weights, for the shader (which adds its own easing and stagger). */
  readonly raw = new Float32Array([1, 0, 0, 0])
  /** Eased weights that add up to 1, for objects placed on the CPU. */
  readonly eased = new Float32Array([1, 0, 0, 0])
  /** Grows by one on every frame that moved. */
  version = 0
  private target = 0

  go(name: LayoutName): void {
    this.target = LAYOUTS.indexOf(name)
  }

  jump(name: LayoutName): void {
    this.go(name)
    this.raw.fill(0)
    this.raw[this.target] = 1
    this.ease()
  }

  tick(delta: number): void {
    if (this.raw[this.target] === 1 && this.version > 0) return
    const step = Math.min(delta, 0.05) / DURATION
    for (let i = 0; i < 4; i++) {
      const goal = i === this.target ? 1 : 0
      const now = this.raw[i]!
      this.raw[i] = goal > now ? Math.min(1, now + step) : Math.max(0, now - step)
    }
    this.ease()
  }

  weight(name: LayoutName): number {
    return this.eased[LAYOUTS.indexOf(name)]!
  }

  private ease(): void {
    let sum = 0
    for (let i = 0; i < 4; i++) {
      const w = this.raw[i]!
      this.eased[i] = w * w * (3 - 2 * w) + w * 1e-3
      sum += this.eased[i]!
    }
    for (let i = 0; i < 4; i++) this.eased[i] = this.eased[i]! / sum
    this.version++
  }
}

export const morph = new Morph()
