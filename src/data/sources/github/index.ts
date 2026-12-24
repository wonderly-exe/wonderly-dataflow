import { formatDay, formatNumber } from '../../format'
import { SourceError, type Fetched } from '../../net/http'
import { DAY } from '../../query'
import type { ImportIssue } from '../../types'
import type { EntityDetail, Snapshot, WorldConnector } from '../adapter'
import { githubApi, type Commit, type CommitPage, type Repo } from './api'
import { commitsDataset, repositoriesDataset, viewFor } from './normalize'

const MAX_REPO_PAGES = 5
const COMMIT_PAGES = 3

/** Accepts `name`, `@name` and the address of a profile. */
export function parseLogin(input: string): string {
  const cleaned = input.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '')
  if (!cleaned) throw new SourceError('invalid', 'Enter a GitHub username.')
  if (!/^[a-z\d][a-z\d_-]{0,38}$/i.test(cleaned)) {
    throw new SourceError('invalid', 'A GitHub username has only letters, digits and hyphens, and at most 39 characters.')
  }
  return cleaned
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : 'The request failed.')
/** Cancelling must stop everything. Any other failure of a secondary request only leaves a gap that is stated. */
const rethrowCancel = (error: unknown): void => {
  if (error instanceof SourceError && error.kind === 'cancelled') throw error
}

export const github: WorldConnector = {
  info: {
    id: 'github',
    name: 'GitHub',
    status: 'ready',
    summary: 'Public repositories, languages, stars, forks and recent commits of any account. No token is needed.',
  },
  parseInput: parseLogin,

  async load(input, { http, signal, onProgress, maxAge }): Promise<Snapshot> {
    const api = githubApi(http, { signal, maxAge })
    onProgress?.('Finding the account')
    const profile = await api.profile(input).catch((error: unknown): never => {
      if (error instanceof SourceError && error.kind === 'not-found') throw new SourceError('not-found', `GitHub has no public account called "${input}".`)
      throw error
    })
    const { login, publicRepos, type } = profile.value
    const answers: Fetched<unknown>[] = [profile]
    const notices: string[] = []

    const readRepos = async (): Promise<Repo[]> => {
      const pages = Math.min(MAX_REPO_PAGES, Math.ceil(publicRepos / 100))
      const repos: Repo[] = []
      for (let page = 1; page <= pages; page++) {
        onProgress?.(pages > 1 ? `Reading repositories, part ${page} of ${pages}` : 'Reading repositories')
        try {
          const answer = await api.repos(login, page)
          answers.push(answer)
          repos.push(...answer.value)
        } catch (error) {
          rethrowCancel(error)
          if (page === 1) throw error
          notices.push(`Only the first ${repos.length} repositories could be read. ${reason(error)}`)
          return repos
        }
      }
      if (publicRepos > MAX_REPO_PAGES * 100) {
        notices.push(`This account has ${formatNumber(publicRepos)} repositories. The ${formatNumber(repos.length)} with the most recent pushes were read.`)
      }
      // The list can shift between two pages, which would repeat a repository.
      return [...new Map(repos.map((r) => [r.id, r])).values()]
    }

    // An organization writes no commits itself, so its activity is what happens in its repositories.
    const isOrganization = type === 'Organization'
    const readCommits = async (): Promise<CommitPage | null> => {
      const all: Commit[] = []
      let total = 0
      let incomplete = false
      for (let page = 1; page <= COMMIT_PAGES; page++) {
        try {
          const answer = await api.commits(`${isOrganization ? 'org' : 'author'}:${login}`, page)
          answers.push(answer)
          total = answer.value.total
          incomplete ||= answer.value.incomplete
          all.push(...answer.value.commits)
          if (answer.value.commits.length < 100) break
        } catch (error) {
          rethrowCancel(error)
          if (page === 1) {
            notices.push(`Commits could not be read, so activity is unknown. ${reason(error)}`)
            return null
          }
          notices.push(`Only the latest ${all.length} commits could be read. ${reason(error)}`)
          break
        }
      }
      return { total, incomplete, commits: [...new Map(all.map((c) => [`${c.owner}/${c.repo}/${c.sha}`, c])).values()] }
    }

    const [repos, history] = await Promise.all([readRepos(), readCommits()])
    onProgress?.('Placing the repositories')

    const issues: ImportIssue[] = []
    const noLanguage = repos.filter((r) => r.language === null).length
    if (noLanguage) issues.push({ level: 'info', code: 'no-language', message: 'GitHub detects no language in some repositories. They are shown as "No language".', count: noLanguage })

    const commits = history?.commits ?? []
    const commitIssues: ImportIssue[] = []
    if (history && history.total > commits.length) {
      commitIssues.push({ level: 'info', code: 'latest-only', message: `GitHub reports ${formatNumber(history.total)} commits. The latest ${formatNumber(commits.length)} were read.` })
    }
    if (history?.incomplete) commitIssues.push({ level: 'warning', code: 'incomplete', message: 'GitHub ran out of time while searching, so some commits may be missing.' })
    commitIssues.push({ level: 'info', code: 'default-branch', message: 'GitHub’s search covers public commits on default branches only.' })

    const elsewhere = commits.filter((c) => c.owner.toLowerCase() !== login.toLowerCase()).length
    if (elsewhere) notices.push(`${formatNumber(elsewhere)} of the ${formatNumber(commits.length)} latest commits went to repositories of other accounts. They are in the Explorer, not in the scene.`)

    const fetchedAt = Math.min(...answers.map((a) => a.fetchedAt))
    const p = profile.value
    return {
      id: `github:${login.toLowerCase()}`,
      connector: 'github', input: login, service: 'GitHub', title: p.name ?? login, url: p.url, image: p.avatar, about: p.bio,
      facts: [
        ['Account', `@${login}`],
        ['Public repositories', formatNumber(publicRepos)],
        ['Followers', formatNumber(p.followers)],
        ...(p.location ? [['Location', p.location] as [string, string]] : []),
        ['On GitHub since', formatDay(Date.parse(p.createdAt))],
        ...(history ? [[isOrganization ? 'Commits in its repositories' : 'Public commits', formatNumber(history.total)] as [string, string]] : []),
      ],
      datasets: [
        repositoriesDataset(login, repos, fetchedAt, issues),
        ...(history ? [commitsDataset(login, commits, fetchedAt, commitIssues)] : []),
      ],
      view: viewFor(login, history !== null, isOrganization),
      fetchedAt,
      staleReason: answers.find((a) => a.staleReason)?.staleReason ?? null,
      notices,
    }
  },

  async loadDetail(snapshot, key, { http, signal, maxAge }): Promise<EntityDetail> {
    const api = githubApi(http, { signal, maxAge })
    const notices: string[] = []
    const [languages, weeks] = await Promise.all([
      api.languages(snapshot.input, key).catch((error: unknown) => {
        rethrowCancel(error)
        notices.push(`The languages could not be read. ${reason(error)}`)
        return null
      }),
      api.participation(snapshot.input, key).catch((error: unknown) => {
        rethrowCancel(error)
        notices.push(`The weekly activity could not be read. ${reason(error)}`)
        return null
      }),
    ])
    const lastWeek = weeks && Math.floor(weeks.fetchedAt / DAY) * DAY - 7 * DAY
    return {
      shares: languages && { title: 'Languages, by size of code', items: Object.entries(languages.value).map(([name, value]) => ({ key: name, value })) },
      series: weeks && lastWeek !== null
        ? {
            title: 'Commits by everyone, last 52 weeks', unit: 'commits',
            points: weeks.value.map((value, i) => ({ t: lastWeek - (weeks.value.length - 1 - i) * 7 * DAY, value })),
          }
        : null,
      notices,
    }
  },
}
