import { describe, expect, it } from 'vitest'
import { importFile } from '../src/data/sources/file'
import type { Dataset } from '../src/data/types'

const load = (name: string, text: string): Dataset =>
  importFile({ name, text, bytes: text.length, id: 't', importedAt: '2026-01-01T00:00:00Z' })
const codes = (d: Dataset): string[] => d.report.issues.map((i) => i.code)
const values = (d: Dataset, name: string) => d.columns.find((c) => c.name === name)!.values

describe('CSV import', () => {
  it('detects types and keeps missing separate from zero', () => {
    const d = load('a.csv', 'date,visits,page\n2026-01-01,0,/a\n2026-01-02,,/b\n2026-01-03,"1,250",/a\n')
    expect(d.columns.map((c) => c.type)).toEqual(['date', 'number', 'text'])
    expect(values(d, 'visits')).toEqual([0, null, 1250])
  })
  it('reports invalid values and keeps their raw text', () => {
    const good = Array.from({ length: 20 }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')},${i}`).join('\n')
    const d = load('a.csv', `date,n\n${good}\n2026-02-30,oops\n`)
    expect(values(d, 'date')[20]).toBeNull()
    expect(d.columns[0]!.rejected[20]).toBe('2026-02-30')
    expect(d.columns[1]!.rejected[20]).toBe('oops')
    expect(codes(d).filter((c) => c === 'type-mismatch')).toHaveLength(2)
  })
  it('keeps duplicates, and says where they are', () => {
    const d = load('a.csv', 'a,b\n1,x\n1,x\n2,y\n')
    expect(d.rowCount).toBe(3)
    expect(d.report.duplicateRows).toEqual([1])
  })
  it('keeps leading zeros as text', () => {
    expect(values(load('a.csv', 'phone\n0791\n0792\n'), 'phone')).toEqual(['0791', '0792'])
  })
  it('reads day-first dates by evidence, and admits when it cannot tell', () => {
    expect(values(load('a.csv', 'date\n03/04/2026\n25/04/2026\n'), 'date')[0]).toBe(Date.UTC(2026, 3, 3))
    expect(values(load('a.csv', 'date\n03/04/2026\n04/25/2026\n'), 'date')[0]).toBe(Date.UTC(2026, 2, 4))
    expect(codes(load('a.csv', 'date\n03/04/2026\n05/04/2026\n'))).toContain('ambiguous-date')
  })
  it('reads compact dates only in date columns', () => {
    const d = load('a.csv', 'date,code\n20260105,20260105\n20260106,20260106\n')
    expect(d.columns.map((c) => c.type)).toEqual(['date', 'number'])
  })
  it('converts zoned times to UTC', () => {
    expect(values(load('a.csv', 'at\n2026-01-01T01:30:00+03:00\n'), 'at')[0]).toBe(Date.UTC(2025, 11, 31, 22, 30))
  })
  it('reads Arabic headers and digits', () => {
    const d = load('a.csv', 'التاريخ,الزيارات\n2026-01-01,١٢٣\n2026-01-02,٤٥\n')
    expect(values(d, 'الزيارات')).toEqual([123, 45])
  })
  it('reports uneven rows and keeps the extra values', () => {
    const d = load('a.csv', 'a,b\n1\n1,2,3\n')
    expect(codes(d)).toEqual(expect.arrayContaining(['short-rows', 'long-rows']))
    expect(d.columns).toHaveLength(3)
    expect(d.columns[2]!.values).toEqual([null, 3])
  })
  it('refuses empty and binary files with a clear message', () => {
    expect(() => load('a.csv', '  ')).toThrow('empty')
    expect(() => load('a.csv', 'a,b\n')).toThrow('no rows')
    expect(() => load('a.csv', 'PK\u0000\u0001')).toThrow('not a text file')
  })
})

describe('JSON import', () => {
  it('flattens nested objects and finds a nested list', () => {
    const d = load('a.json', '{"page":1,"rows":[{"a":{"b":1},"t":[1]},{"a":{"b":2},"c":"x"}]}')
    expect(d.columns.map((c) => c.name)).toEqual(['a.b', 't', 'c'])
    expect(codes(d)).toEqual(expect.arrayContaining(['nested-list', 'list-values']))
  })
  it('reads JSON Lines', () => {
    expect(load('a.ndjson', '{"a":1}\n{"a":2}\n').rowCount).toBe(2)
  })
  it('refuses malformed and shapeless JSON', () => {
    expect(() => load('a.json', '{"a":')).toThrow('not valid JSON')
    expect(() => load('a.json', '{"a":1}')).toThrow('No list of records')
  })
})
