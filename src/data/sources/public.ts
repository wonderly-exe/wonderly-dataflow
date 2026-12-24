import { toDataset } from '../normalize'
import { SourceError } from '../net/http'
import { DAY } from '../query'
import type { Dataset, ImportIssue } from '../types'
import type { DatasetConnector, LoadContext } from './adapter'

export interface PublicInput {
  dataset: string
  /** What a person typed, for datasets that ask for something. */
  query: string
}

export interface PublicDataset {
  id: string
  name: string
  provider: string
  about: string
  asks?: { label: string; initial: string; hint: string }
  load(query: string, context: LoadContext): Promise<Dataset>
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null
const numberOr = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const textOr = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

function records(body: string, list: string): Json[] {
  let json: unknown
  try {
    json = JSON.parse(body)
  } catch {
    throw new SourceError('invalid', 'The service sent an answer that is not valid JSON.')
  }
  const items = isObject(json) ? json[list] : undefined
  if (!Array.isArray(items)) throw new SourceError('invalid', `The service changed its answer. "${list}" is missing.`)
  return items.filter(isObject)
}

const BANDS: [number, string][] = [[6, 'M 6 and above'], [5, 'M 5 to 5.9'], [4, 'M 4 to 4.9'], [-Infinity, 'M 2.5 to 3.9']]

const earthquakes: PublicDataset = {
  id: 'usgs-earthquakes',
  name: 'Earthquakes, last 30 days',
  provider: 'US Geological Survey',
  about: 'Every recorded earthquake of magnitude 2.5 or more, with its time, place, depth and strength.',
  async load(_, { http, signal, onProgress, maxAge }) {
    onProgress?.('Asking the US Geological Survey')
    const url = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson'
    const { value, fetchedAt } = await http.get(url, {
      maxAge, signal,
      parse: (body) =>
        records(body, 'features').map((f) => {
          const p = isObject(f.properties) ? f.properties : {}
          const point = isObject(f.geometry) && Array.isArray(f.geometry.coordinates) ? f.geometry.coordinates : []
          return { time: numberOr(p.time), mag: numberOr(p.mag), place: textOr(p.place), type: textOr(p.type), lon: numberOr(point[0]), lat: numberOr(point[1]), depth: numberOr(point[2]), url: textOr(p.url) }
        }),
    })
    const issues: ImportIssue[] = [
      { level: 'info', code: 'derived', message: 'Two columns are derived: "region" is the end of the place name, and "strength" groups the magnitude.' },
      { level: 'info', code: 'utc-days', message: 'Times are in UTC and grouped by UTC day.' },
    ]
    return toDataset(value, [
      { key: 'time', type: 'date', read: (q) => q.time },
      { key: 'magnitude', type: 'number', read: (q) => q.mag },
      { key: 'strength', type: 'text', read: (q) => (q.mag === null ? null : BANDS.find(([from]) => q.mag! >= from)![1]) },
      { key: 'region', type: 'text', read: (q) => q.place?.split(', ').at(-1) ?? null },
      { key: 'place', type: 'text', read: (q) => q.place },
      { key: 'depth_km', type: 'number', read: (q) => q.depth },
      { key: 'latitude', type: 'number', read: (q) => q.lat },
      { key: 'longitude', type: 'number', read: (q) => q.lon },
      { key: 'type', type: 'text', read: (q) => q.type },
      { key: 'url', type: 'text', read: (q) => q.url },
    ], {
      id: 'public-usgs-earthquakes', name: 'Earthquakes', origin: 'import', issues,
      source: { kind: 'public', label: 'US Geological Survey, earthquake.usgs.gov', importedAt: new Date(fetchedAt).toISOString() },
      // Magnitudes cannot be added up, so the measure is the number of earthquakes.
      mapping: { time: 'time', measure: null, branch: 'region', flow: 'strength' },
    })
  },
}

const ACCESS = { desktop: 'Desktop', 'mobile-web': 'Mobile web', 'mobile-app': 'Mobile app' } as const
const MAX_ARTICLES = 4
const compactDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10).replaceAll('-', '')

const wikipedia: PublicDataset = {
  id: 'wikipedia-views',
  name: 'Wikipedia page views',
  provider: 'Wikimedia Foundation',
  about: 'Daily views of English Wikipedia articles by people, for the last 90 days, split by device.',
  asks: { label: 'Article titles', initial: 'Data visualization, Astronomy', hint: `Up to ${MAX_ARTICLES}, separated by commas` },
  async load(query, { http, signal, onProgress, maxAge }) {
    const articles = [...new Set(query.split(',').map((a) => a.trim()).filter(Boolean))]
    if (articles.length === 0) throw new SourceError('invalid', 'Enter at least one article title.')
    if (articles.length > MAX_ARTICLES) throw new SourceError('invalid', `Enter at most ${MAX_ARTICLES} articles.`)
    // The service publishes a day after it ends, so the last two days are left out.
    const to = Math.floor(Date.now() / DAY) * DAY - 2 * DAY
    const from = to - 89 * DAY
    const missing: string[] = []
    let fetchedAt = Date.now()
    const parts = await Promise.all(articles.flatMap((article) =>
      Object.entries(ACCESS).map(async ([access, device]) => {
        const title = encodeURIComponent(article.replaceAll(' ', '_'))
        const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/${access}/user/${title}/daily/${compactDay(from)}/${compactDay(to)}`
        try {
          const answer = await http.get(url, {
            maxAge, signal,
            parse: (body) => records(body, 'items').map((i) => ({ day: textOr(i.timestamp), views: numberOr(i.views) })),
          })
          fetchedAt = Math.min(fetchedAt, answer.fetchedAt)
          return answer.value.map((v) => ({ ...v, article, device }))
        } catch (error) {
          if (!(error instanceof SourceError) || error.kind !== 'not-found') throw error
          missing.push(`${article}, ${device.toLowerCase()}`)
          return []
        }
      }),
    ))
    onProgress?.('Checking every row')
    const rows = parts.flat()
    if (rows.length === 0) throw new SourceError('not-found', 'Wikipedia has no views for these titles. Titles are case-sensitive after the first letter.')
    const issues: ImportIssue[] = [{ level: 'info', code: 'people-only', message: 'Views by known crawlers are left out.' }]
    if (missing.length) issues.push({ level: 'warning', code: 'no-records', message: 'The service has no records for some combinations. They are absent, not zero.', count: missing.length, examples: missing.slice(0, 5) })
    return toDataset(rows, [
      { key: 'date', type: 'date', dateOnly: true, read: (r) => (r.day ? Date.UTC(+r.day.slice(0, 4), +r.day.slice(4, 6) - 1, +r.day.slice(6, 8)) : null) },
      { key: 'article', type: 'text', read: (r) => r.article },
      { key: 'device', type: 'text', read: (r) => r.device },
      { key: 'views', type: 'number', read: (r) => r.views },
    ], {
      id: `public-wikipedia-${articles.join('-').toLowerCase().replace(/[^\p{L}\d]+/gu, '-')}`, name: 'Wikipedia views', origin: 'import', issues,
      source: { kind: 'public', label: 'Wikimedia Foundation, wikimedia.org', importedAt: new Date(fetchedAt).toISOString() },
      mapping: { time: 'date', measure: 'views', branch: 'article', flow: 'device' },
    })
  },
}

export const PUBLIC_DATASETS: PublicDataset[] = [earthquakes, wikipedia]

export const publicData: DatasetConnector<PublicInput> = {
  info: {
    id: 'public',
    name: 'Public datasets',
    status: 'ready',
    summary: 'Open data that anyone may read, straight from the organization that publishes it.',
  },
  async load(input, context) {
    const entry = PUBLIC_DATASETS.find((d) => d.id === input.dataset)
    if (!entry) throw new SourceError('invalid', 'This public dataset is not in the catalog.')
    const dataset = await entry.load(input.query, context)
    return { ...dataset, source: { ...dataset.source, request: { connector: 'public', input } } }
  },
}
