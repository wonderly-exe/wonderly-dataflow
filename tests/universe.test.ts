import { describe, expect, it } from 'vitest'
import { importFile } from '../src/data/sources/file'
import { createDemo } from '../src/demo/generate'
import { LAYOUTS, barHeight, computeLayouts } from '../src/universe/model/layouts'
import { MAX_POINTS, buildPoints } from '../src/universe/model/points'
import { buildUniverse } from '../src/universe/model/system'

const demo = createDemo()
const model = buildUniverse(demo.projects, demo.datasets)
const layouts = computeLayouts(model)

describe('universe model', () => {
  it('draws exactly one point per row', () => {
    const points = buildPoints(model, layouts)
    expect(points.count).toBe(demo.datasets.reduce((a, d) => a + d.rowCount, 0))
    for (const buffer of [points.table, points.constellation, points.timeline, points.flowA, points.flowC, points.info]) {
      expect(buffer.every(Number.isFinite)).toBe(true)
    }
  })
  it('has one bar per day in every layout, and none for a missing day', () => {
    const system = model.systems[0]!
    expect(system.series).toHaveLength(180)
    const gap = system.series.findIndex((p) => p.value === null)
    expect(gap).toBeGreaterThan(0)
    expect(barHeight(system, gap)).toBe(0)
    for (const name of LAYOUTS) expect(layouts[name].systems[0]!.bars).toHaveLength(180)
  })
  it('keeps an unconnected project unknown', () => {
    const harbor = model.systems.find((s) => s.dataset === null)!
    expect(harbor.total).toBeNull()
    expect(harbor.series).toEqual([])
  })
  it('keeps systems apart in the constellation', () => {
    const c = layouts.constellation.systems
    c.forEach((a, i) => c.slice(i + 1).forEach((b) => {
      expect(Math.hypot(a.center[0] - b.center[0], a.center[2] - b.center[2])).toBeGreaterThan(a.ring + b.ring)
    }))
  })
  it('accepts a dataset with no date, no category and no number', () => {
    const d = importFile({ name: 'x.csv', text: 'a\nfoo\nbar\n', bytes: 1, id: 'x', importedAt: '' })
    const m = buildUniverse([{ id: 'x', name: 'x', origin: 'import', datasetId: 'x' }], [d])
    expect(m.systems[0]!.total).toBe(2)
    expect(buildPoints(m, computeLayouts(m)).constellation.every(Number.isFinite)).toBe(true)
  })
  it('samples very large datasets to stay within its budget', () => {
    const text = `n\n${Array.from({ length: 130_000 }, (_, i) => i).join('\n')}`
    const d = importFile({ name: 'x.csv', text, bytes: 1, id: 'x', importedAt: '' })
    const m = buildUniverse([{ id: 'x', name: 'x', origin: 'import', datasetId: 'x' }], [d])
    const points = buildPoints(m, computeLayouts(m))
    expect(points.count).toBeLessThanOrEqual(MAX_POINTS)
    expect(points.rows).toBe(130_000)
  })
})
