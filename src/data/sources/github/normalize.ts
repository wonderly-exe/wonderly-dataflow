import { isoToMs, toDataset, type Field } from '../../normalize'
import type { Dataset, DatasetSource, ImportIssue } from '../../types'
import type { EntityView } from '../adapter'
import type { Commit, Repo } from './api'

const REPO_FIELDS: Field<Repo>[] = [
  { key: 'repository', type: 'text', read: (r) => r.name },
  { key: 'language', type: 'text', read: (r) => r.language },
  { key: 'stars', type: 'number', read: (r) => r.stars },
  { key: 'forks', type: 'number', read: (r) => r.forks },
  { key: 'open_issues', type: 'number', read: (r) => r.openIssues },
  { key: 'created', type: 'date', read: (r) => isoToMs(r.createdAt) },
  { key: 'last_push', type: 'date', read: (r) => isoToMs(r.pushedAt) },
  { key: 'license', type: 'text', read: (r) => r.license },
  { key: 'topics', type: 'text', read: (r) => r.topics.join(', ') || null },
  { key: 'size_kb', type: 'number', read: (r) => r.sizeKb },
  { key: 'is_fork', type: 'boolean', read: (r) => r.isFork },
  { key: 'archived', type: 'boolean', read: (r) => r.archived },
  { key: 'description', type: 'text', read: (r) => r.description },
  { key: 'url', type: 'text', read: (r) => r.url },
]

const commitFields = (login: string): Field<Commit>[] => [
  { key: 'date', type: 'date', read: (c) => isoToMs(c.date) },
  { key: 'repository', type: 'text', read: (c) => c.repo },
  { key: 'owner', type: 'text', read: (c) => c.owner },
  // A commit can go to someone else's repository with the same name, so only this account's are matched.
  { key: 'own_repository', type: 'text', read: (c) => (c.owner.toLowerCase() === login.toLowerCase() ? c.repo : null) },
  { key: 'message', type: 'text', read: (c) => c.message },
  { key: 'sha', type: 'text', read: (c) => c.sha },
  { key: 'url', type: 'text', read: (c) => c.url },
]

export const repositoriesId = (login: string): string => `github-${login}-repositories`
export const commitsId = (login: string): string => `github-${login}-commits`

const sourceOf = (login: string, fetchedAt: number): DatasetSource => ({
  kind: 'github', label: `GitHub REST API, @${login}`, importedAt: new Date(fetchedAt).toISOString(), request: { connector: 'github', input: login },
})

export const repositoriesDataset = (login: string, repos: Repo[], fetchedAt: number, issues: ImportIssue[]): Dataset =>
  toDataset(repos, REPO_FIELDS, {
    id: repositoriesId(login), name: `${login} repositories`, origin: 'live', source: sourceOf(login, fetchedAt), issues,
    mapping: { time: 'created', measure: 'stars', branch: 'language', flow: null },
  })

export const commitsDataset = (login: string, commits: Commit[], fetchedAt: number, issues: ImportIssue[]): Dataset =>
  toDataset(commits, commitFields(login), {
    id: commitsId(login), name: `${login} commits`, origin: 'live', source: sourceOf(login, fetchedAt), issues,
    mapping: { time: 'date', measure: null, branch: 'repository', flow: 'owner' },
  })

export const viewFor = (login: string, withCommits: boolean, isOrganization: boolean): EntityView => ({
  entities: repositoriesId(login),
  key: 'repository', label: 'repository', description: 'description', url: 'url',
  category: 'language', categoryMissing: 'No language', size: 'stars', reach: 'forks', start: 'created', end: 'last_push',
  secondary: { column: 'is_fork', label: 'forks of other projects' },
  facts: ['language', 'forks', 'open_issues', 'created', 'last_push', 'license', 'topics', 'size_kb', 'archived'],
  events: withCommits ? { dataset: commitsId(login), entity: 'own_repository', time: 'date' } : null,
  nouns: {
    entity: ['repository', 'repositories'], category: ['language', 'languages'], size: ['star', 'stars'], reach: ['fork', 'forks'],
    // For a person only their own commits are read, so a repository with other authors must not look idle.
    event: isOrganization ? ['commit', 'commits'] : [`commit by ${login}`, `commits by ${login}`], start: 'created', end: 'last push',
  },
})
