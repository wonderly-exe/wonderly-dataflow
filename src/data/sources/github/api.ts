import { SourceError, type Fetched, type HttpClient, type RequestOptions } from '../../net/http'

const API = 'https://api.github.com'
const HEADERS = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10' }

export interface Profile {
  login: string
  name: string | null
  type: string
  bio: string | null
  avatar: string
  url: string
  location: string | null
  followers: number
  following: number
  publicRepos: number
  createdAt: string
}
export interface Repo {
  id: number
  name: string
  description: string | null
  url: string
  language: string | null
  stars: number
  forks: number
  openIssues: number
  sizeKb: number
  topics: string[]
  license: string | null
  isFork: boolean
  archived: boolean
  createdAt: string
  pushedAt: string | null
}
export interface Commit {
  sha: string
  message: string
  url: string
  date: string
  repo: string
  owner: string
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const count = (v: unknown): number => {
  if (typeof v !== 'number') throw new SourceError('invalid', 'GitHub answered in a form that DATAFLOW does not know. A count is missing.')
  return v
}
const required = (v: unknown): string => {
  if (typeof v !== 'string') throw new SourceError('invalid', 'GitHub answered in a form that DATAFLOW does not know. A name or date is missing.')
  return v
}
/** Addresses are used as links, so only web addresses may pass. */
const link = (v: unknown): string => {
  const url = required(v)
  if (!/^https:\/\//.test(url)) throw new SourceError('invalid', 'GitHub returned an address that is not a web address.')
  return url
}

function read(body: string): unknown {
  try {
    return JSON.parse(body)
  } catch {
    throw new SourceError('invalid', 'GitHub sent an answer that is not valid JSON.')
  }
}
const object = (v: unknown): Json => {
  if (!isObject(v)) throw new SourceError('invalid', 'GitHub answered in a form that DATAFLOW does not know.')
  return v
}
const list = (v: unknown): Json[] => {
  if (!Array.isArray(v)) throw new SourceError('invalid', 'GitHub answered in a form that DATAFLOW does not know.')
  return v.map(object)
}

export const parseProfile = (body: string): Profile => {
  const p = object(read(body))
  return {
    login: required(p.login), name: text(p.name), type: required(p.type), bio: text(p.bio), avatar: link(p.avatar_url), url: link(p.html_url),
    location: text(p.location), followers: count(p.followers), following: count(p.following), publicRepos: count(p.public_repos), createdAt: required(p.created_at),
  }
}

export const parseRepos = (body: string): Repo[] =>
  list(read(body)).map((r) => ({
    id: count(r.id), name: required(r.name), description: text(r.description), url: link(r.html_url), language: text(r.language),
    stars: count(r.stargazers_count), forks: count(r.forks_count), openIssues: count(r.open_issues_count), sizeKb: count(r.size),
    topics: Array.isArray(r.topics) ? r.topics.filter((t) => typeof t === 'string') : [],
    license: isObject(r.license) ? (text(r.license.spdx_id) ?? text(r.license.name)) : null,
    isFork: r.fork === true, archived: r.archived === true, createdAt: required(r.created_at), pushedAt: text(r.pushed_at),
  }))

export interface CommitPage {
  total: number
  incomplete: boolean
  commits: Commit[]
}
export const parseCommits = (body: string): CommitPage => {
  const page = object(read(body))
  return {
    total: count(page.total_count),
    incomplete: page.incomplete_results === true,
    commits: list(page.items).map((item) => {
      const commit = object(item.commit)
      const repository = object(item.repository)
      return {
        sha: required(item.sha), url: link(item.html_url),
        // The first line is the title of a commit. The rest can be very long.
        message: required(commit.message).split('\n', 1)[0]!.slice(0, 200),
        date: required(object(commit.author).date), repo: required(repository.name), owner: required(object(repository.owner).login),
      }
    }),
  }
}

export const parseLanguages = (body: string): Record<string, number> =>
  Object.fromEntries(Object.entries(object(read(body))).map(([name, bytes]) => [name, count(bytes)]))

export const parseParticipation = (body: string): number[] => {
  const { all } = object(read(body))
  if (!Array.isArray(all)) throw new SourceError('invalid', 'GitHub sent no weekly activity.')
  return all.map(count)
}

type Options = Omit<RequestOptions<unknown>, 'parse' | 'headers'>

/** The public GitHub REST API, read without any token. */
export function githubApi(http: HttpClient, options: Options) {
  const get = <T>(path: string, parse: (body: string) => T, more: Options = {}): Promise<Fetched<T>> =>
    http.get(`${API}${path}`, { ...options, ...more, headers: HEADERS, parse })
  const repo = (owner: string, name: string): string => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`
  return {
    profile: (login: string) => get(`/users/${encodeURIComponent(login)}`, parseProfile),
    repos: (login: string, page: number) => get(`/users/${encodeURIComponent(login)}/repos?per_page=100&sort=pushed&page=${page}`, parseRepos),
    commits: (query: string, page: number) =>
      get(`/search/commits?q=${encodeURIComponent(query)}&sort=author-date&order=desc&per_page=100&page=${page}`, parseCommits),
    languages: (owner: string, name: string) => get(`${repo(owner, name)}/languages`, parseLanguages),
    participation: (owner: string, name: string) => get(`${repo(owner, name)}/stats/participation`, parseParticipation, { retriesWhilePending: 2 }),
  }
}
