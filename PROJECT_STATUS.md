# DATAFLOW: status and handoff

**Milestone 2, real data sources: built.** Updated 24 December 2026.
Milestone 1, the interactive 3D foundation, is below it and still in place.

## Works today

- **Sources.** One menu over the scene shows the active source and switches between them without a reload.
- **GitHub.** Any public username or organization, without a token. Repositories, languages, stars, forks and the
  latest 300 public commits shape the universe. Selecting a repository reads its languages and 52 weeks of commits.
- **REST API.** Any address with JSON or CSV that needs no key and allows web pages. Refresh in the Explorer.
- **Public data.** Earthquakes of the last 30 days (USGS) and Wikipedia page views (Wikimedia).
- **Files.** CSV, TSV, JSON and JSON Lines, read in a worker, with an import report.
- **States.** Loading with cancel, no such account, no repositories, rate limit with its reset time, offline.
  When a service fails, the saved copy is shown with its age and the reason.
- **Universe.** Constellation, Timeline, Flow and 2D, for the demo, for own data and for a live account.
- **Workspace, Explorer, palette (Ctrl K)** and the **database schema** with Row Level Security, as before.

## Not built

- Sources that need a key (GA4, Firebase, Supabase, private GitHub data). They need the server side first.
- Accounts, cloud storage and sync. Imports live in one browser.
- Saved views and dashboards, chart export, joining datasets.

## Checked against the real services

On the owner's laptop, without a token: two GitHub accounts matched the API (repository counts, stars, forks, main
language), the earthquake feed matched its own count, and Wikipedia and a REST address loaded. High quality no longer
turns black when a project opens. With a large account the Constellation runs at about 56 frames a second at Balanced
and about 30 at High (Intel UHD 620, 1920x1080, on battery).

## Technical decisions

| Decision | Reason |
|---|---|
| The universe reads an `EntityView`, never a service | A second connector of this kind needs no 3D change |
| No GitHub token field | A token in a web page can be read by others |
| Saved answers live in their own browser database | Clearing them can never delete an imported file |
| A closed service is not asked again before its reset time | More requests only use up the next hour |
| Failed commit search means unknown activity, not zero | Missing is not zero |
| Point positions for all layouts sit on the GPU, and a weight blends them | Morphing 30,000 rows costs nothing on the CPU |
| Labels are plain DOM nodes moved in the render loop | Drei `Html` creates a React root per label |
| Three.js is held at 0.187 | `postprocessing` does not accept 0.188 yet |
| Post-processing loads only at high quality | Integrated graphics are the target |
| Color never identifies a project by itself | Four blues cannot pass a color-vision check, so names are always shown |
| 28-day insight windows | Whole weeks, so weekends do not pose as trends |

## Known limits

- Names that would cover a more important one are hidden in the scene of an account. Point at an object, or use the list.
- GitHub finds commits on default branches only. At most 500 repositories and 300 commits are read.
- An address that does not allow web pages (CORS) looks the same to a browser as a lost connection.
- For own data, bar heights are scaled within each project, so compare shapes and not heights.
- Above 60,000 rows the points are an even sample, and the scene says so. Bars and totals use every row.
- Times without a time zone are grouped by the day as written, and zoned times by UTC day.
- React Three Fiber logs a deprecation warning for `THREE.Clock`. It is harmless and comes from the library.

## Next

The server side for sources that need a key, starting with the one the product owner picks.

## Map

`src/data/sources` connectors, `src/data/net` network and saved answers, `src/data` engine, `src/demo` demo
records, `src/universe/model` layouts, `src/universe/scene` 3D, `src/features` screens, `src/ui` shared parts,
`src/state` store and connecting, `supabase` schema, `tests`.
