import { describe, expect, it, vi } from 'vitest'
import { memoryCache } from '../src/data/net/cache'
import { SourceError, createHttp, type RateLimit } from '../src/data/net/http'

const URL_A = 'https://api.example.com/items/1'
const json = (value: unknown, status = 200, headers: Record<string, string> = {}): Response => new Response(status === 202 ? null : JSON.stringify(value), { status, headers })
const parse = (body: string): unknown => JSON.parse(body)

function setup(...answers: (Response | Error)[]) {
  const clock = { now: 1_000_000 }
  const rates: RateLimit[] = []
  const fetch = vi.fn(async (..._: Parameters<typeof globalThis.fetch>) => {
    const next = answers.shift()
    if (!next) throw new Error('No answer left')
    if (next instanceof Error) throw next
    return next
  })
  const http = createHttp({ fetch, cache: memoryCache(), now: () => clock.now, wait: async () => undefined, onRate: (r) => rates.push(r) })
  return { http, fetch, clock, rates }
}
const failure = (promise: Promise<unknown>): Promise<SourceError> => promise.then(() => { throw new Error('It should have failed') }, (e: unknown) => e as SourceError)

describe('http client', () => {
  it('uses a fresh saved copy without a request, and asks again once it is old', async () => {
    const { http, fetch, clock } = setup(json(1), json(2))
    await http.get(URL_A, { parse, maxAge: 100 })
    clock.now += 50
    expect((await http.get(URL_A, { parse, maxAge: 100 })).value).toBe(1)
    expect(fetch).toHaveBeenCalledTimes(1)
    clock.now += 100
    expect((await http.get(URL_A, { parse, maxAge: 100 })).value).toBe(2)
  })

  it('falls back to a saved copy and says why', async () => {
    const { http, clock } = setup(json('old'), json({}, 503), new TypeError('Failed to fetch'))
    await http.get(URL_A, { parse })
    clock.now += 10
    for (const reason of [/503/, /could not be reached/]) {
      const answer = await http.get(URL_A, { parse })
      expect(answer).toMatchObject({ value: 'old', fetchedAt: 1_000_000 })
      expect(answer.staleReason).toMatch(reason)
    }
  })

  it('reports something that no longer exists, even when a copy is saved', async () => {
    const { http } = setup(json('old'), json({}, 404))
    await http.get(URL_A, { parse })
    expect((await failure(http.get(URL_A, { parse }))).kind).toBe('not-found')
  })

  it('stops asking a service that has reached its limit, until the limit resets', async () => {
    const headers = { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1060' }
    const { http, fetch, clock, rates } = setup(json({}, 403, headers), json('open again'))
    const error = await failure(http.get(URL_A, { parse }))
    expect(error).toMatchObject({ kind: 'rate-limit', retryAt: 1_060_000 })
    expect(rates).toEqual([{ resource: 'core', limit: 60, remaining: 0, resetAt: 1_060_000 }])
    expect((await failure(http.get('https://api.example.com/items/2', { parse }))).kind).toBe('rate-limit')
    expect(fetch).toHaveBeenCalledTimes(1)
    clock.now = 1_060_001
    expect((await http.get(URL_A, { parse })).value).toBe('open again')
  })

  it('tells a refusal from a limit', async () => {
    expect((await failure(setup(json({}, 403)).http.get(URL_A, { parse }))).kind).toBe('denied')
    expect((await failure(setup(json({}, 429, { 'retry-after': '30' })).http.get(URL_A, { parse })))).toMatchObject({ kind: 'rate-limit', retryAt: 1_030_000 })
  })

  it('waits while the service is still computing, then gives up with a clear reason', async () => {
    expect((await setup(json(0, 202), json([1])).http.get(URL_A, { parse, retriesWhilePending: 2 })).value).toEqual([1])
    expect((await failure(setup(json(0, 202), json(0, 202)).http.get(URL_A, { parse, retriesWhilePending: 1 }))).kind).toBe('pending')
  })

  it('sends no cookies and no page address', async () => {
    const { http, fetch } = setup(json(1))
    await http.get(URL_A, { parse })
    expect(fetch.mock.calls[0]![1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
  })
})
