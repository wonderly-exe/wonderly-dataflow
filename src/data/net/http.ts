/**
 * The one way out to the network. Every connector reads through it, so time limits, rate limits,
 * saved copies and error messages behave the same for every source.
 */
export type FailureKind = 'offline' | 'timeout' | 'not-found' | 'rate-limit' | 'denied' | 'server' | 'invalid' | 'pending' | 'cancelled'

export class SourceError extends Error {
  readonly kind: FailureKind
  /** Epoch milliseconds after which a retry can work. */
  readonly retryAt: number | undefined
  constructor(kind: FailureKind, message: string, retryAt?: number) {
    super(message)
    this.kind = kind
    this.retryAt = retryAt
  }
}

export interface RateLimit {
  resource: string
  limit: number
  remaining: number
  resetAt: number
}

export interface CacheEntry {
  url: string
  fetchedAt: number
  value: unknown
}
export interface ResponseCache {
  get(url: string): Promise<CacheEntry | undefined>
  set(entry: CacheEntry): Promise<void>
}

export interface Fetched<T> {
  value: T
  fetchedAt: number
  /** Why an older saved copy was used in place of a new answer. `null` when nothing went wrong. */
  staleReason: string | null
}

export interface RequestOptions<T> {
  /** Reads and validates the body. What it returns is what gets saved, so it should keep only what is needed. */
  parse: (body: string) => T
  /** A saved copy younger than this many milliseconds is used without a request. */
  maxAge?: number
  headers?: Record<string, string>
  signal?: AbortSignal | undefined
  /** Extra attempts while the service answers 202, "still being computed". */
  retriesWhilePending?: number
}

export interface HttpClient {
  get<T>(url: string, options: RequestOptions<T>): Promise<Fetched<T>>
}

interface HttpDependencies {
  fetch: typeof fetch
  cache: ResponseCache
  now?: () => number
  wait?: (ms: number) => Promise<void>
  onRate?: (rate: RateLimit) => void
  timeout?: number
}

export const MAX_RESPONSE_BYTES = 50 * 1024 * 1024
const TIMEOUT = 20_000
/** A saved copy can stand in for these. A missing account or a bad address must be reported instead. */
const RECOVERABLE: ReadonlySet<FailureKind> = new Set(['offline', 'timeout', 'rate-limit', 'server'])

const hostOf = (url: string): string => new URL(url).host

function readRate(headers: Headers): RateLimit | null {
  const limit = headers.get('x-ratelimit-limit')
  const remaining = headers.get('x-ratelimit-remaining')
  const reset = headers.get('x-ratelimit-reset')
  if (limit === null || remaining === null || reset === null) return null
  return { resource: headers.get('x-ratelimit-resource') ?? 'core', limit: +limit, remaining: +remaining, resetAt: +reset * 1000 }
}

function failureFor(response: Response, url: string, now: number): SourceError {
  const { status, headers } = response
  const rate = readRate(headers)
  const retryAfter = Number(headers.get('retry-after'))
  if (status === 429 || (status === 403 && (rate?.remaining === 0 || retryAfter > 0))) {
    return new SourceError('rate-limit', `${hostOf(url)} has a limit on requests, and it is used up for now.`, retryAfter > 0 ? now + retryAfter * 1000 : rate?.resetAt)
  }
  if (status === 404 || status === 410) return new SourceError('not-found', `${hostOf(url)} has nothing at this address.`)
  if (status === 401 || status === 403) return new SourceError('denied', `${hostOf(url)} refused the request. This address may need a key.`)
  if (status >= 500) return new SourceError('server', `${hostOf(url)} has a problem right now (error ${status}).`)
  return new SourceError('invalid', `${hostOf(url)} did not accept the request (error ${status}).`)
}

export function createHttp({ fetch: request, cache, now = Date.now, wait = (ms) => new Promise((r) => setTimeout(r, ms)), onRate, timeout = TIMEOUT }: HttpDependencies): HttpClient {
  async function send(url: string, headers: Record<string, string>, signal: AbortSignal | undefined): Promise<{ status: number; body: string }> {
    const limit = AbortSignal.timeout(timeout)
    try {
      const response = await request(url, {
        headers,
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
        // No cookie or login ever travels with a request to a data source.
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
      const rate = readRate(response.headers)
      if (rate) onRate?.(rate)
      if (!response.ok) throw failureFor(response, url, now())
      if (Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES) throw new SourceError('invalid', 'The answer is larger than 50 MB, which is the limit.')
      const body = response.status === 202 ? '' : await response.text()
      if (body.length > MAX_RESPONSE_BYTES) throw new SourceError('invalid', 'The answer is larger than 50 MB, which is the limit.')
      return { status: response.status, body }
    } catch (error) {
      if (error instanceof SourceError) throw error
      if (signal?.aborted) throw new SourceError('cancelled', 'Cancelled.')
      if (limit.aborted) throw new SourceError('timeout', `${hostOf(url)} did not answer within ${timeout / 1000} seconds.`)
      // A browser gives the same bare error for a lost connection and for a service that refuses web pages (CORS).
      throw new SourceError('offline', `${hostOf(url)} could not be reached. Either the connection failed, or the service does not allow requests from a web page.`)
    }
  }

  /** Until when each part of a service is closed. Asking a closed service again only extends the wait. */
  const closed = new Map<string, SourceError>()
  const partOf = (url: string): string => `${hostOf(url)}/${new URL(url).pathname.split('/')[1]}`
  const closedError = (url: string): SourceError | undefined => {
    const error = closed.get(partOf(url))
    return error?.retryAt && error.retryAt > now() ? error : undefined
  }

  return {
    async get(url, { parse, maxAge = 0, headers = {}, signal, retriesWhilePending = 0 }) {
      const saved = (await cache.get(url).catch(() => undefined)) as (CacheEntry & { value: ReturnType<typeof parse> }) | undefined
      if (saved && now() - saved.fetchedAt < maxAge) return { value: saved.value, fetchedAt: saved.fetchedAt, staleReason: null }
      try {
        const limited = closedError(url)
        if (limited) throw limited
        let answer = await send(url, headers, signal)
        for (let i = 0; answer.status === 202 && i < retriesWhilePending; i++) {
          await wait(1500 * (i + 1))
          if (signal?.aborted) throw new SourceError('cancelled', 'Cancelled.')
          answer = await send(url, headers, signal)
        }
        if (answer.status === 202) throw new SourceError('pending', `${hostOf(url)} is still computing this. Try again in a minute.`)
        const value = parse(answer.body)
        const fetchedAt = now()
        // A full or blocked storage must not turn a good answer into a failure.
        await cache.set({ url, fetchedAt, value }).catch(() => undefined)
        return { value, fetchedAt, staleReason: null }
      } catch (error) {
        if (error instanceof SourceError && error.kind === 'rate-limit') closed.set(partOf(url), error)
        if (saved && error instanceof SourceError && RECOVERABLE.has(error.kind)) {
          return { value: saved.value, fetchedAt: saved.fetchedAt, staleReason: error.message }
        }
        throw error
      }
    },
  }
}
