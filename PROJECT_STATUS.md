# DATAFLOW: status and handoff

**Milestone 1, the interactive 3D foundation: built.** Updated 24 December 2026.

## Works today

- **Landing.** The live scene tells the story while you scroll: table, project, timeline, flow.
- **Universe.** Orbit, pan, zoom, hover, select and open. Constellation, Timeline, Flow and a 2D view.
  30,684 demo rows are drawn as individual points in one draw call.
- **Workspace.** Range presets and custom dates, comparison with the previous period, trend with gaps
  and unusual days, rankings that filter each other, insights with their method, unavailable metrics.
- **Explorer.** CSV, TSV, JSON and JSON Lines import in a worker, import report, virtual table, search,
  filters, sorting, chart builder, and a mapping that places the dataset in the universe.
- **Navigation.** Go-to palette (Ctrl K), keyboard access to every project, phone layouts, reduced motion.
- **Database schema** with Row Level Security. Tested, not applied to any Supabase project.

## Not built

- Accounts, cloud storage and sync. Imports live in one browser.
- Live connections (GA4, Firebase, Supabase, REST). The Sources page says so.
- Saved views and dashboards, chart export, joining datasets.

## Technical decisions

| Decision | Reason |
|---|---|
| Point positions for all layouts sit on the GPU, and a weight blends them | Morphing 30,000 rows costs nothing on the CPU |
| Labels are plain DOM nodes moved in the render loop | Drei `Html` creates a React root per label |
| Three.js is held at 0.187 | `postprocessing` does not accept 0.188 yet |
| Post-processing loads only at high quality | Integrated graphics are the target |
| Color never identifies a project by itself | Four blues cannot pass a color-vision check, so names are always shown |
| 28-day insight windows | Whole weeks, so weekends do not pose as trends |
| No GSAP | Motion and the render loop cover everything so far |

## Known limits

- Bar heights are scaled within each project, so compare shapes across projects and not heights.
- Above 60,000 rows the points are an even sample, and the scene says so. Bars and totals use every row.
- Times without a time zone are grouped by the day as written, and zoned times by UTC day.
- React Three Fiber logs a deprecation warning for `THREE.Clock`. It is harmless and comes from the library.

## Next

Connect the first real source. The product owner chooses which website comes first and what it already
records. Until then, the quickest real data is a CSV export placed in the universe through the Explorer.

## Map

`src/data` engine, `src/demo` demo records, `src/universe/model` layouts, `src/universe/scene` 3D,
`src/features` screens, `src/ui` shared parts, `src/state` store, `supabase` schema, `tests`.
