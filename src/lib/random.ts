export const DAY = 86_400_000
export const toDay = (iso: string): number => Date.parse(`${iso}T00:00:00Z`)

/** Small seeded generator, so demo records and jitter are identical on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
