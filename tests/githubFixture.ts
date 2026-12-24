/** Answers in the shape of the GitHub REST API. The account is invented, and used by the tests only. */
interface RepoSpec {
  name: string
  language: string | null
  stars: number
  forks?: number
  created: string
  pushed: string
  fork?: boolean
}

export const repoJson = (login: string, r: RepoSpec, id: number): object => ({
  id, name: r.name, full_name: `${login}/${r.name}`, description: `About ${r.name}`, html_url: `https://github.com/${login}/${r.name}`,
  language: r.language, stargazers_count: r.stars, forks_count: r.forks ?? 0, open_issues_count: 2, size: 120, topics: ['data'],
  license: { key: 'mit', spdx_id: 'MIT', name: 'MIT License' }, fork: r.fork ?? false, archived: false, created_at: r.created, pushed_at: r.pushed,
})

export const profileJson = (login: string, repos: number, type = 'User'): object => ({
  login, id: 1, name: 'Test Account', type, bio: 'Used by tests', avatar_url: 'https://avatars.githubusercontent.com/u/1', html_url: `https://github.com/${login}`,
  location: null, followers: 12, following: 3, public_repos: repos, created_at: '2015-01-02T00:00:00Z',
})

export const commitJson = (owner: string, repo: string, date: string, n: number): object => ({
  sha: n.toString(16).padStart(40, '0'), html_url: `https://github.com/${owner}/${repo}/commit/${n}`,
  commit: { message: `Change ${n}\n\nLong text`, author: { name: 'x', date } }, repository: { name: repo, owner: { login: owner } },
})

const LANGUAGES = ['TypeScript', 'Python', 'JavaScript', 'Go', 'Rust', 'HTML', 'C++', 'Shell', 'Ruby', null]

/** A larger account, for looking at the scene. */
export function largeAccount(login: string, count: number): { repos: object[]; commits: object[] } {
  let seed = 3
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647
  const day = (year: number): string => new Date(Date.UTC(year, Math.floor(random() * 12), 1 + Math.floor(random() * 27))).toISOString()
  const specs = Array.from({ length: count }, (_, i): RepoSpec => {
    const year = 2016 + Math.floor(random() * 10)
    return {
      name: `repository-${i + 1}`, language: LANGUAGES[Math.floor(random() ** 1.8 * LANGUAGES.length)]!, stars: Math.floor(10 ** (random() * 4.6)) - 1,
      forks: Math.floor(10 ** (random() * 3)) - 1, created: day(year), pushed: day(Math.min(2026, year + Math.floor(random() * 5) + 1)), fork: random() < 0.15,
    }
  })
  const end = Date.UTC(2026, 11, 23)
  return {
    repos: specs.map((s, i) => repoJson(login, s, i + 1)),
    commits: Array.from({ length: 300 }, (_, i) =>
      commitJson(i % 25 === 0 ? 'someone-else' : login, `repository-${1 + Math.floor(random() ** 2 * count)}`, new Date(end - i * 14 * 3_600_000).toISOString(), i + 1)),
  }
}
