# DATAFLOW: project context

> "Turn your data into something you can explore."

This file is the source of truth for **what** DATAFLOW is and **why**. How to work on it is in
[PROJECT_INSTRUCTIONS.md](PROJECT_INSTRUCTIONS.md). What exists today is in
[PROJECT_STATUS.md](PROJECT_STATUS.md).

Statements marked **[Assumption]** were decided by the development team, not by the product owner.
They are safe to change.

## 1. Identity

| | |
|---|---|
| Name | DATAFLOW |
| Concept | A living data universe |
| Category | Interactive data intelligence and visualization |
| Repository | `wonderly-dataflow` |
| Ecosystem | Part of Wonderly, but it runs, builds and deploys on its own. It has no code or service dependency on other Wonderly projects. |

## 2. Vision

DATAFLOW turns datasets and website analytics into something a person can explore: a 3D universe
for seeing structure and relationships, and precise 2D tools for reading exact values. The universe
is an interface to the data. It never replaces accurate analysis.

The product grows in two stages.

- **Stage A, personal.** An analytics environment for its creator's own websites, projects and files.
- **Stage B, multi-user.** Accounts, workspaces, connected providers and saved dashboards for anyone.

Stage A is built first. Its boundaries are chosen so that Stage B adds to it and does not rewrite it.

## 3. Goals

1. Make the first impression unforgettable, and the tenth visit useful.
2. Show only values that can be traced to a record in a named source.
3. Work on an ordinary laptop: integrated graphics and 16 GB of memory.
4. Stay modular: a new data source or a new visualization is a new file, not a refactor.

## 4. Target experience

| Area | Purpose |
|---|---|
| Landing | Explains the idea with the live 3D scene itself |
| Universe | Every project is a system, and its records, days, pages and traffic sources are the matter in it |
| Workspace | One project's analytics: totals, trend, sources, pages, devices, comparison, date range |
| Explorer | Import CSV or JSON, check it, filter, sort, search, aggregate and chart it |
| Sources | What is connected, what is not, and what each connection needs |
| Insights | Transparent, rule-based findings that show how they were computed |

### Visual identity

Cinematic, intelligent and minimal. Deep navy and near-black space, electric blue and cyan light,
violet highlights. References are scientific visualization and space exploration interfaces.
Avoid generic dashboard templates, excessive neon, unnecessary cards and random motion.

### Visual grammar of the universe

Nothing in the scene is decoration. Every mark has a data meaning.

| Mark | Meaning |
|---|---|
| Point of light | One row of a dataset. Brightness follows the row's measure |
| System core | One project. Size follows its total |
| Bar in the ring | One day. Height follows that day's total. A gap is a day with no data |
| Satellite | One page (or the category chosen as the "branch") |
| Hub | One traffic source (or the category chosen as the "flow") |
| Stream | Volume from a hub to a project |
| Hollow dashed system | A project with no data source. It is unknown, not zero |

A connected account, such as a GitHub user, is drawn with the same marks at a smaller scale:

| Mark | Meaning for a GitHub account |
|---|---|
| System | One repository. The core follows its stars and the ring its forks, both on a logarithmic scale |
| Color and cluster | The main language |
| Hub and stream | A language, and its link to a repository. After selection, streams follow the share of code |
| Point of light | One public commit, from the latest 300 |
| Bar in the ring | Commits in one period. All repositories share one scale |
| Line in the timeline | From the date a repository was created to its last push |

The same marks rearrange into three perspectives: **Constellation** (relationships),
**Timeline** (change) and **Flow** (source to project to page). A **2D** view carries the same
information for small screens, assistive technology and machines without WebGL.

## 5. Data integrity

- Never fabricate analytics. Demo data is generated, is labelled DEMO DATA wherever it appears, and
  lives apart from imported data.
- Missing is not zero. Both have their own look.
- Unavailable metrics are named as unavailable, with the reason.
- Imports never lose data silently. Every conversion, assumption and rejected value is reported.

## 6. Architecture

```
connector ──> http client (cache, limits, errors) ──> normalize + validate ──> Dataset (columnar) + ImportReport
                                                          │
                                       query engine (filter, group, compare)
                                          │               │               │
                                   universe model     workspace        explorer
                                          │
                              layouts (constellation, timeline, flow, table)
                                          │
                                     3D renderer / 2D view
```

| Layer | Folder | Rule |
|---|---|---|
| Connectors | `src/data/sources` | One per service. Knows its addresses and its answers, and nothing about 3D |
| Fetching and caching | `src/data/net` | The only code that uses the network. Time limits, rate limits, saved copies |
| Normalization | `src/data/normalize.ts`, `src/data/parse` | Turns answers and files into a `Dataset`, with a report |
| Data | `src/data` | Pure TypeScript. No React, no Three.js, no DOM |
| Universe model | `src/universe/model` | Turns datasets into systems, and systems into positions. Pure and tested |
| Rendering | `src/universe/scene` | Draws the model. Never computes a metric |
| Interface | `src/features`, `src/ui` | Asks the data layer. Never aggregates by itself |
| State | `src/state` | Selection, perspective, imported datasets |
| Backend | `supabase/` | Schema and Row Level Security. Not connected yet |

### Extension points

- **New dataset source:** implement `DatasetConnector` in `src/data/sources` and add it to `registry.ts`.
- **New account-like source:** implement `WorldConnector`. It returns a `Snapshot` with an `EntityView`
  that says which column is the size, the ring, the category and the dates. The 3D code stays as it is.
- **New perspective:** add a layout to `src/universe/model/layouts.ts`. The scene morphs into it.
- **New insight:** add a rule to `src/data/insights.ts`.
- **New storage:** implement `DatasetStore`. The browser store is one; Supabase will be another.

## 7. Technology decisions

| Choice | Why it fits |
|---|---|
| React + TypeScript + Vite | Typed, fast to iterate, and builds to static files that any host can serve |
| Three.js + React Three Fiber + Drei | Declarative 3D that shares state with the interface |
| Custom GLSL for points and streams | Moves tens of thousands of records on the GPU, which integrated graphics can afford |
| Zustand | Small shared state that the render loop can read without re-rendering React |
| Tailwind CSS | One set of design tokens, no style drift |
| Motion | Interface transitions. Camera and scene motion are handled in the render loop, so **GSAP is left out** until something needs it |
| Apache ECharts (loaded on demand) | Precise interactive charts, including large series |
| Papa Parse in a Web Worker | Correct CSV parsing without freezing the interface |
| Hash routing | Deploys on any static host with no server rules |
| Supabase (planned) | Postgres, authentication and Row Level Security for Stage B |

## 8. Milestone 1: the interactive 3D foundation

**In scope**

- Landing, universe with three perspectives and a 2D view, selection, hover and camera travel.
- Project workspace driven by the query engine.
- CSV and JSON import with validation, preview, filtering, sorting, search and charts.
- Placing an imported dataset in the universe.
- Demo datasets, clearly labelled.
- Database schema with Row Level Security, tested, not deployed.

**Out of scope**

- Accounts, cloud storage, live provider connections, saved dashboards, AI insights.

**Done when** the app runs locally from a clean clone, every interaction above has been exercised in
a real browser, the tests pass, and the production build is static and deployable.

## 9. Assumptions

- **[Assumption]** Imported files stay in the browser (IndexedDB) until accounts exist.
- **[Assumption]** Import limits are 50 MB and 500,000 rows per file.
- **[Assumption]** Dates without a time zone are read as calendar dates and are not shifted.
- **[Assumption]** The interface is in English. Data in any language, including Arabic, is supported.
- **[Assumption]** The universe shows one source at a time, so demo, own and live data never mix.
- **[Assumption]** At most 36 repositories are drawn, by stars or by last push. The Explorer has all that were read.
- **[Assumption]** Forked repositories are left out of the scene until asked for.
- **[Assumption]** Answers are reused for 15 minutes, because GitHub allows 60 requests an hour without a token.
- **[Assumption]** Real project names stay out of this repository, because it is public.

## 10. Future direction

1. Live sources that need no key: GitHub, REST addresses and public datasets. Built in milestone 2.
2. Supabase accounts, workspaces and synced datasets.
3. Google Analytics 4, Firebase and custom REST adapters, with credentials kept on the server.
4. Saved views and dashboards, then sharing.
