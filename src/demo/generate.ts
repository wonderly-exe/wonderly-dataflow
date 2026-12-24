import type { Dataset, Project } from '../data/types'
import { buildDataset, type RawTable } from '../data/parse/build'
import { DAY, mulberry32, toDay } from '../lib/random'

/**
 * DEMO DATA. Fictional projects with generated records. The generator is seeded, so the values are
 * the same on every load. Rows go through the same import pipeline as a real file.
 */
interface DemoSpec {
  id: string
  name: string
  description: string
  seed: number
  daily: number
  growth: number
  weekend: number
  sources: Record<string, number>
  /** Change of a source's weight from the first day to the last. */
  drift?: Record<string, number>
  pages: Record<string, number>
  mobile: number
  countries?: Record<string, number>
  events?: Record<string, { factor: number; source?: string }>
  outage?: [string, string]
}

const FROM = toDay('2026-06-27')
const DAYS = 180

const SPECS: DemoSpec[] = [
  {
    id: 'demo-halcyon',
    name: 'Halcyon Books',
    description: 'A fictional online bookshop',
    seed: 11,
    daily: 940,
    growth: 0.45,
    weekend: 1.18,
    sources: { 'Google Search': 42, Direct: 21, Instagram: 17, Newsletter: 13, 'Partner sites': 7 },
    pages: { '/': 30, '/new-releases': 25, '/gift-guide': 18, '/authors': 12, '/checkout': 15 },
    mobile: 0.64,
    countries: { 'United Kingdom': 48, Ireland: 14, Germany: 13, France: 11, Netherlands: 8, Other: 6 },
    events: { '2026-11-27': { factor: 2.9 }, '2026-11-28': { factor: 2.2 } },
    outage: ['2026-09-14', '2026-09-18'],
  },
  {
    id: 'demo-northlight',
    name: 'Northlight Journal',
    description: 'A fictional science magazine',
    seed: 23,
    daily: 620,
    growth: 0.8,
    weekend: 0.62,
    sources: { 'Google Search': 38, Direct: 14, Newsletter: 24, 'Partner sites': 16, GitHub: 8 },
    drift: { Newsletter: 1.1, 'Google Search': -0.25 },
    pages: { '/deep-sea-light': 34, '/': 22, '/quiet-ice': 19, '/archive': 14, '/about': 11 },
    mobile: 0.48,
    countries: { 'United States': 39, Canada: 17, Norway: 14, Japan: 12, Jordan: 10, Other: 8 },
    events: { '2026-10-13': { factor: 4.2, source: 'Partner sites' } },
  },
  {
    id: 'demo-fieldnote',
    name: 'Fieldnote App',
    description: 'A fictional note-taking product',
    seed: 37,
    daily: 480,
    growth: -0.38,
    weekend: 0.45,
    sources: { Direct: 40, GitHub: 25, 'Google Search': 23, Newsletter: 12 },
    drift: { GitHub: -0.6 },
    pages: { '/docs': 37, '/': 24, '/changelog': 16, '/pricing': 14, '/download': 9 },
    mobile: 0.22,
  },
  {
    id: 'demo-varga',
    name: 'Studio Varga',
    description: 'A fictional design portfolio',
    seed: 53,
    daily: 170,
    growth: 0.15,
    weekend: 0.8,
    sources: { Instagram: 46, Direct: 24, 'Google Search': 18, 'Partner sites': 12 },
    pages: { '/work': 41, '/': 28, '/process': 18, '/contact': 13 },
    mobile: 0.71,
    events: { '2026-08-20': { factor: 3.4, source: 'Instagram' } },
  },
]

const HEADERS = ['date', 'source', 'landing_page', 'device', 'visits', 'pageviews']

function generateRows(spec: DemoSpec): RawTable {
  const random = mulberry32(spec.seed)
  const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0)
  const [pageSum, countrySum] = [sum(spec.pages), sum(spec.countries ?? {})]
  const rows: (string | null)[][] = []

  const pickCountry = (): string => {
    let ticket = random() * countrySum
    for (const [name, weight] of Object.entries(spec.countries ?? {})) if ((ticket -= weight) <= 0) return name
    return 'Other'
  }

  for (let d = 0; d < DAYS; d++) {
    const ms = FROM + d * DAY
    const iso = new Date(ms).toISOString().slice(0, 10)
    if (spec.outage && iso >= spec.outage[0] && iso < spec.outage[1]) continue
    const progress = d / (DAYS - 1)
    const weekday = new Date(ms).getUTCDay()
    const rhythm = weekday === 0 || weekday === 6 ? spec.weekend : 1
    const event = spec.events?.[iso]
    const level = spec.daily * (1 + spec.growth * progress) * rhythm * (0.9 + random() * 0.2)

    const weights = Object.entries(spec.sources).map(([name, w]) => [name, w * (1 + (spec.drift?.[name] ?? 0) * progress)] as const)
    const weightSum = weights.reduce((a, [, w]) => a + w, 0)
    for (const [source, weight] of weights) {
      const boost = event && (!event.source || event.source === source) ? (event.source ? event.factor * 3 : event.factor) : 1
      for (const [page, pageWeight] of Object.entries(spec.pages)) {
        for (const device of ['Mobile', 'Desktop']) {
          const deviceShare = device === 'Mobile' ? spec.mobile : 1 - spec.mobile
          const expected = level * boost * (weight / weightSum) * (pageWeight / pageSum) * deviceShare
          const visits = Math.round(expected * (0.65 + random() * 0.7))
          if (visits === 0) continue
          // A few records have no page view count, as real exports do.
          const pageviews = random() < 0.004 ? null : String(Math.round(visits * (1.4 + random() * 1.8)))
          const row = [iso, source, page, device, String(visits), pageviews]
          if (spec.countries) row.push(pickCountry())
          rows.push(row)
        }
      }
    }
  }
  return { headers: spec.countries ? [...HEADERS, 'country'] : HEADERS, rows, issues: [] }
}

export function createDemo(): { datasets: Dataset[]; projects: Project[] } {
  const datasets = SPECS.map((spec) =>
    buildDataset(generateRows(spec), {
      id: spec.id,
      name: spec.name,
      origin: 'demo',
      source: { kind: 'demo', label: 'Generated demo records', importedAt: '2026-12-24T00:00:00.000Z' },
    }),
  )
  const projects: Project[] = SPECS.map(({ id, name, description }) => ({ id, name, description, origin: 'demo', datasetId: id }))
  projects.push({
    id: 'demo-harbor',
    name: 'Harbor Events',
    description: 'A fictional project with no data source',
    origin: 'demo',
    datasetId: null,
  })
  return { datasets, projects }
}
