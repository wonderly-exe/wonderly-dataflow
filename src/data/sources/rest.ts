import { SourceError } from '../net/http'
import { buildDataset } from '../parse/build'
import { parseCsv } from '../parse/csv'
import { parseJson } from '../parse/json'
import type { DatasetConnector } from './adapter'

export interface RestInput {
  name: string
  url: string
  /** Dotted path to the list of records. Empty finds the largest list by itself. */
  path: string
}

const SECRET_NAME = /^(api[-_]?key|key|token|access[-_]?token|secret|client[-_]?secret|password|pwd|auth|authorization|signature|sig|appid|app[-_]?id)$/i
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/

/** Refuses addresses that would put a secret in the browser, before any request is made. */
export function checkEndpoint(text: string): URL {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    throw new SourceError('invalid', 'Enter a full address, such as https://example.com/data.json.')
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL.test(url.hostname))) {
    throw new SourceError('invalid', 'The address must start with https://. Only a server on this computer may use http://.')
  }
  const secret = [...url.searchParams.keys()].find((name) => SECRET_NAME.test(name))
  if (url.username || url.password || secret) {
    throw new SourceError(
      'denied',
      `This address carries a ${secret ? `"${secret}"` : 'login'}. A key in a web page can be read by others, so DATAFLOW does not accept one. Sources with keys need the server side, which is not built yet.`,
    )
  }
  return url
}

export const rest: DatasetConnector<RestInput> = {
  info: {
    id: 'rest',
    name: 'REST API',
    status: 'ready',
    summary: 'Any address that answers with JSON records or CSV, needs no key and allows requests from web pages.',
  },
  async load({ name, url: text, path }, { http, signal, onProgress, maxAge }) {
    const url = checkEndpoint(text)
    onProgress?.(`Asking ${url.host}`)
    const answer = await http.get(url.href, {
      maxAge,
      signal: signal ?? undefined,
      headers: { Accept: 'application/json, text/csv;q=0.9, */*;q=0.5' },
      parse: (body) => body,
    })
    if (answer.staleReason) throw new SourceError('offline', answer.staleReason)
    onProgress?.('Checking every row')
    const body = answer.value
    if (/^\s*<(!doctype|html)/i.test(body)) throw new SourceError('invalid', 'This address answers with a web page, not with data.')
    const isJson = path.trim() !== '' || /^\s*[[{]/.test(body)
    return buildDataset(isJson ? parseJson(body, path.trim()) : parseCsv(body), {
      id: crypto.randomUUID(),
      name: name.trim() || url.host,
      origin: 'import',
      source: { kind: 'rest', label: url.host + url.pathname, importedAt: new Date(answer.fetchedAt).toISOString(), bytes: body.length, request: { connector: 'rest', input: { name, url: text, path } } },
    })
  },
}
