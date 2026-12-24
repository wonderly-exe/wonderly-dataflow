import { describe, expect, it } from 'vitest'
import { memoryCache } from '../src/data/net/cache'
import { createHttp } from '../src/data/net/http'
import type { LoadContext, Snapshot } from '../src/data/sources/adapter'
import { github, parseLogin } from '../src/data/sources/github'
import { getColumn } from '../src/data/types'
import { MAX_ENTITIES, buildEntityUniverse } from '../src/universe/model/entities'
import { entityLayouts } from '../src/universe/model/entityLayouts'
import { commitJson, largeAccount, profileJson, repoJson } from './githubFixture'

const OPTIONS = { order: 'size', includeSecondary: false } as const

/** Answers by path. A number stands for an error status. */
function context(routes: Record<string, unknown>): { ctx: LoadContext; asked: string[] } {
  const asked: string[] = []
  const http = createHttp({
    cache: memoryCache(), wait: async () => undefined,
    fetch: async (input) => {
      const url = new URL(String(input))
      const page = url.searchParams.get('page') ?? '1'
      asked.push(url.pathname + (url.searchParams.has('q') ? `?${url.searchParams.get('q')}` : ''))
      const answer = routes[`${url.pathname}#${page}`] ?? routes[url.pathname] ?? 404
      return typeof answer === 'number' ? new Response('{}', { status: answer }) : new Response(JSON.stringify(answer))
    },
  })
  return { ctx: { http, maxAge: 0 }, asked }
}

const repos = [
  repoJson('ada', { name: 'engine', language: 'TypeScript', stars: 900, forks: 40, created: '2020-01-01T00:00:00Z', pushed: '2026-06-01T00:00:00Z' }, 1),
  repoJson('ada', { name: 'notes', language: null, stars: 0, created: '2021-01-01T00:00:00Z', pushed: '2021-02-01T00:00:00Z' }, 2),
  repoJson('ada', { name: 'copy', language: 'Go', stars: 5, created: '2022-01-01T00:00:00Z', pushed: '2022-02-01T00:00:00Z', fork: true }, 3),
]
const commits = [commitJson('ada', 'engine', '2026-06-01T10:00:00Z', 1), commitJson('ada', 'engine', '2026-05-20T10:00:00Z', 2), commitJson('other', 'engine', '2026-05-10T10:00:00Z', 3)]
const ROUTES = { '/users/ada': profileJson('ada', 3), '/users/ada/repos': repos, '/search/commits': { total_count: 41, incomplete_results: false, items: commits } }
const load = (routes: Record<string, unknown> = ROUTES): Promise<Snapshot> => github.load('ada', context(routes).ctx)

describe('GitHub username', () => {
  it('accepts a name, a mention and a profile address', () => {
    for (const text of ['ada', ' @ada ', 'https://github.com/ada', 'github.com/ada/engine?tab=x']) expect(parseLogin(text)).toBe('ada')
  })
  it('refuses anything else before a request is made', () => {
    for (const text of ['', 'two words', '../etc', 'a'.repeat(40)]) expect(() => parseLogin(text)).toThrow()
  })
})

describe('GitHub account', () => {
  it('keeps every value that GitHub states', async () => {
    const snapshot = await load()
    const table = snapshot.datasets[0]!
    expect(table.origin).toBe('live')
    expect(getColumn(table, 'stars')!.values).toEqual([900, 0, 5])
    expect(getColumn(table, 'language')!.values).toEqual(['TypeScript', null, 'Go'])
    expect(snapshot.datasets[1]!.rowCount).toBe(3)
    expect(snapshot.notices.join()).toMatch(/1 of the 3 latest commits went to repositories of other accounts/)
  })

  it('names an account that does not exist', async () => {
    await expect(load({})).rejects.toMatchObject({ kind: 'not-found', message: expect.stringContaining('"ada"') })
  })

  it('says whose commits are counted', async () => {
    expect((await load()).view.nouns.event[1]).toBe('commits by ada')
  })

  it('searches the repositories of an organization, not its commits as an author', async () => {
    const { ctx, asked } = context({ ...ROUTES, '/users/ada': profileJson('ada', 3, 'Organization') })
    await github.load('ada', ctx)
    expect(asked).toContain('/search/commits?org:ada')
  })

  it('still shows the repositories when commits fail, and calls activity unknown', async () => {
    const snapshot = await load({ ...ROUTES, '/search/commits': 503 })
    expect(snapshot.view.events).toBeNull()
    expect(snapshot.notices.join()).toMatch(/activity is unknown/)
    const universe = buildEntityUniverse(snapshot, OPTIONS)
    expect(universe.systems[0]!.series).toEqual([])
  })

  it('refuses an answer in an unknown form instead of filling gaps', async () => {
    await expect(load({ ...ROUTES, '/users/ada/repos': [{ ...repos[0], stargazers_count: undefined }] })).rejects.toMatchObject({ kind: 'invalid' })
  })

  it('reads the detail of one repository, and states the part that failed', async () => {
    const snapshot = await load()
    const { ctx } = context({ '/repos/ada/engine/languages': { TypeScript: 300, CSS: 100 }, '/repos/ada/engine/stats/participation': 500 })
    const detail = await github.loadDetail(snapshot, 'engine', ctx)
    expect(detail.shares!.items).toEqual([{ key: 'TypeScript', value: 300 }, { key: 'CSS', value: 100 }])
    expect(detail.series).toBeNull()
    expect(detail.notices.join()).toMatch(/weekly activity could not be read/)
  })
})

describe('universe of an account', () => {
  it('does not repeat "0 stars" when no repository has any', async () => {
    const flat = buildEntityUniverse(await load({ ...ROUTES, '/users/ada/repos': repos.map((r) => ({ ...r, stargazers_count: 0 })) }), OPTIONS)
    expect(flat.sizeless).toBe(true)
    expect(flat.systems.map((s) => s.entity!.caption)).toEqual(['last push Jun 1, 2026', 'last push Feb 1, 2021'])
  })

  it('draws one system per repository, and leaves forks out until asked', async () => {
    const snapshot = await load()
    const universe = buildEntityUniverse(snapshot, OPTIONS)
    expect(universe.systems.map((s) => s.name)).toEqual(['engine', 'notes'])
    expect(universe.secondaryCount).toBe(1)
    expect(buildEntityUniverse(snapshot, { order: 'recent', includeSecondary: true }).systems.map((s) => s.name)).toEqual(['engine', 'copy', 'notes'])
  })

  it('counts exactly the commits of each repository', async () => {
    const [engine, notes] = buildEntityUniverse(await load(), OPTIONS).systems
    expect(engine!.entity!.events).toHaveLength(2)
    expect(engine!.series.reduce((a, p) => a + (p.value ?? 0), 0)).toBe(2)
    expect(notes!.entity!.events).toHaveLength(0)
  })

  it('links a repository to its languages by share once they are known', async () => {
    const snapshot = await load()
    const detail = { shares: { title: '', items: [{ key: 'TypeScript', value: 3 }, { key: 'Unlisted', value: 1 }] }, series: null, notices: [] }
    expect(buildEntityUniverse(snapshot, OPTIONS).systems[0]!.flows).toEqual([{ key: 'TypeScript', value: 1 }])
    expect(buildEntityUniverse(snapshot, OPTIONS, new Map([['engine', detail]])).systems[0]!.flows).toEqual([{ key: 'TypeScript', value: 3 }])
  })

  it('gives an empty universe to an account without repositories', async () => {
    const snapshot = await load({ '/users/ada': profileJson('ada', 0), '/search/commits': { total_count: 0, incomplete_results: false, items: [] } })
    expect(buildEntityUniverse(snapshot, OPTIONS).systems).toEqual([])
  })

  it('places a large account without overlaps, and with finite numbers only', async () => {
    const large = largeAccount('ada', 90)
    const pages = Object.fromEntries([1, 2, 3].map((p) => [`/search/commits#${p}`, { total_count: 900, incomplete_results: false, items: large.commits.slice((p - 1) * 100, p * 100) }]))
    const universe = buildEntityUniverse(await load({ '/users/ada': profileJson('ada', 90), '/users/ada/repos': large.repos, ...pages }), OPTIONS)
    expect(universe.systems).toHaveLength(MAX_ENTITIES)
    expect(universe.matching).toBeGreaterThan(MAX_ENTITIES)
    const layouts = entityLayouts(universe)
    const { systems } = layouts.constellation
    systems.forEach((a, i) => systems.slice(i + 1).forEach((b) => {
      expect(Math.hypot(a.center[0] - b.center[0], a.center[2] - b.center[2])).toBeGreaterThan(a.ring + b.ring)
    }))
    const flat = JSON.stringify(layouts) // NaN and Infinity become null in JSON.
    expect(flat).not.toContain('null')
    for (const s of universe.systems) expect(s.series.reduce((a, p) => a + (p.value ?? 0), 0)).toBe(s.entity!.events.length)
  })
})
