import { describe, expect, it } from 'vitest'
import { findAnomalies, findInsights } from '../src/data/insights'
import { DAY, groupBy, selectRows, timeSeries, total, truncate } from '../src/data/query'
import { importFile } from '../src/data/sources/file'
import { createDemo } from '../src/demo/generate'
import { mulberry32 } from '../src/lib/random'
import { buildUniverse } from '../src/universe/model/system'

const csv = 'date,source,visits\n2026-01-01,A,10\n2026-01-01,B,5\n2026-01-03,A,0\n2026-01-04,B,\n'
const d = importFile({ name: 'x.csv', text: csv, bytes: 1, id: 'x', importedAt: '' })
const [date, source, visits] = d.columns.map((c) => c.key) as [string, string, string]

describe('query engine', () => {
  it('suggests a sensible mapping', () => {
    expect(d.mapping).toMatchObject({ time: date, measure: visits })
  })
  it('filters, searches, and sorts missing values last both ways', () => {
    expect(selectRows(d, { filters: [{ column: source, op: 'eq', value: 'A' }] })).toEqual([0, 2])
    expect(selectRows(d, { search: 'b' })).toEqual([1, 3])
    expect(selectRows(d, { sort: { column: visits, direction: 'asc' } })).toEqual([2, 1, 0, 3])
    expect(selectRows(d, { sort: { column: visits, direction: 'desc' } })).toEqual([0, 1, 2, 3])
  })
  it('keeps no record, no value and zero apart in a series', () => {
    const series = timeSeries(d, selectRows(d), date, visits, 'day')
    expect(series.map((p) => p.value)).toEqual([15, null, 0, null])
  })
  it('aggregates', () => {
    expect(groupBy(d, selectRows(d), { by: source, measure: visits, how: 'sum' })).toEqual([
      { key: 'A', value: 10, rows: 2 },
      { key: 'B', value: 5, rows: 2 },
    ])
    expect(total(d, [3], visits)).toBeNull()
  })
  it('starts weeks on Monday', () => {
    expect(truncate(Date.UTC(2026, 11, 24), 'week')).toBe(Date.UTC(2026, 11, 21))
  })
})

describe('demo data', () => {
  const demo = createDemo()
  it('is labelled, repeatable and has an unconnected project', () => {
    expect(demo.datasets.every((x) => x.origin === 'demo')).toBe(true)
    expect(createDemo().datasets[0]!.columns).toEqual(demo.datasets[0]!.columns)
    expect(demo.projects.some((p) => p.datasetId === null)).toBe(true)
  })
  it('has category totals that add up to the grand total', () => {
    for (const x of demo.datasets) {
      const rows = selectRows(x)
      const sum = groupBy(x, rows, { by: x.mapping.flow!, measure: x.mapping.measure, how: 'sum' }).reduce((a, g) => a + g.value!, 0)
      expect(sum).toBe(total(x, rows, x.mapping.measure))
    }
  })
  it('produces insights that match what was generated', () => {
    const kinds = findInsights(demo.datasets[0]!).map((i) => i.kind)
    expect(kinds).toEqual(expect.arrayContaining(['unusual', 'gap']))
    expect(findInsights(demo.datasets[2]!).find((i) => i.kind === 'trend')?.title).toContain('fell')
  })
  it('does not flag an ordinary weekly rhythm', () => {
    const flat = Array.from({ length: 90 }, (_, i) => ({ t: i * DAY, value: i % 7 > 4 ? 40 : 100 }))
    expect(findAnomalies(flat)).toEqual([])
  })
  it('does not call noise unusual, and still finds a real spike in it', () => {
    const random = mulberry32(5)
    const noisy = Array.from({ length: 90 }, (_, i) => ({ t: i * DAY, value: 200 + random() * 2200 }))
    expect(findAnomalies(noisy)).toEqual([])
    noisy[45]!.value = 9000
    expect(findAnomalies(noisy).map((a) => a.t)).toEqual([45 * DAY])
  })
  it('keeps a category without values unknown', () => {
    const x = importFile({ name: 'x.csv', text: 'city,visits\nA,1\nA,2\nB,\nB,\n', bytes: 1, id: 'x', importedAt: '' })
    const model = buildUniverse([{ id: 'x', name: 'x', origin: 'import', datasetId: 'x' }], [x])
    expect(model.systems[0]!.branches).toEqual([{ key: 'A', value: 3 }, { key: 'B', value: 0, missing: true }])
  })
})
