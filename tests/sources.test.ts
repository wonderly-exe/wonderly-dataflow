import { describe, expect, it } from 'vitest'
import { memoryCache } from '../src/data/net/cache'
import { createHttp } from '../src/data/net/http'
import type { LoadContext } from '../src/data/sources/adapter'
import { publicData } from '../src/data/sources/public'
import { checkEndpoint, rest } from '../src/data/sources/rest'
import { getColumn } from '../src/data/types'

const answering = (answer: (url: URL) => string | number): LoadContext => ({
  maxAge: 0,
  http: createHttp({
    cache: memoryCache(),
    fetch: async (input) => {
      const body = answer(new URL(String(input)))
      return typeof body === 'number' ? new Response('{}', { status: body }) : new Response(body)
    },
  }),
})

describe('REST endpoint', () => {
  it('accepts https, and http only on this computer', () => {
    expect(checkEndpoint(' https://example.com/data.json?page=2 ').host).toBe('example.com')
    expect(checkEndpoint('http://localhost:3000/x').port).toBe('3000')
    for (const url of ['http://example.com', 'ftp://example.com', 'javascript:alert(1)', 'example.com']) expect(() => checkEndpoint(url)).toThrow()
  })
  it('refuses an address that carries a secret', () => {
    for (const url of ['https://example.com/?api_key=abc', 'https://example.com/?access_token=abc', 'https://me:pass@example.com/']) {
      expect(() => checkEndpoint(url)).toThrow(/does not accept/)
    }
  })
  it('reads records at a path, and CSV', async () => {
    const input = { name: '', url: 'https://example.com/data', path: 'result.rows' }
    const nested = await rest.load(input, answering(() => JSON.stringify({ meta: [1, 2, 3], result: { rows: [{ day: '2026-01-01', n: 3 }, { day: '2026-01-02', n: 4 }] } })))
    expect(nested.columns.find((c) => c.name === 'n')!.values).toEqual([3, 4])
    expect(nested.source.request).toEqual({ connector: 'rest', input })
    expect((await rest.load({ ...input, path: '' }, answering(() => 'day,n\n2026-01-01,3\n'))).rowCount).toBe(1)
  })
  it('explains a web page and an address without data', async () => {
    const input = { name: '', url: 'https://example.com/data', path: '' }
    await expect(rest.load(input, answering(() => '<!doctype html><p>Hi</p>'))).rejects.toThrow(/web page/)
    await expect(rest.load(input, answering(() => 404))).rejects.toMatchObject({ kind: 'not-found' })
  })
})

describe('public datasets', () => {
  it('reads earthquakes without inventing a magnitude', async () => {
    const quake = (id: number, mag: number | null): object => ({ id, properties: { time: 1_790_000_000_000 + id, mag, place: '10 km S of Town, Chile', type: 'earthquake', url: 'https://earthquake.usgs.gov/x' }, geometry: { coordinates: [-70, -30, 12] } })
    const dataset = await publicData.load({ dataset: 'usgs-earthquakes', query: '' }, answering(() => JSON.stringify({ features: [quake(1, 6.2), quake(2, null)] })))
    expect(getColumn(dataset, 'strength')!.values).toEqual(['M 6 and above', null])
    expect(getColumn(dataset, 'region')!.values).toEqual(['Chile', 'Chile'])
    expect(dataset.mapping.measure).toBeNull()
  })
  it('leaves a missing device out of the page views, and says so', async () => {
    const dataset = await publicData.load({ dataset: 'wikipedia-views', query: 'Astronomy' }, answering((url) =>
      url.pathname.includes('/mobile-app/') ? 404 : JSON.stringify({ items: [{ timestamp: '2026120100', views: 7 }] })))
    expect(dataset.rowCount).toBe(2)
    expect(dataset.report.issues.some((i) => i.code === 'no-records' && i.count === 1)).toBe(true)
  })
})
