# DATAFLOW: development instructions

For every person and every AI session that works on this repository. Read
[PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) first, then [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Start of a session

1. Read the three documents above. Do not restate the vision back to the owner.
2. `npm install`, then `npm run check`. Start from a green state.
3. Inspect the code you are about to change. Keep what works.
4. Work on one complete, testable milestone.

## Hard rules

**Data**
- Never invent a metric, a trend or an API response.
- Every number on screen comes from `src/data` and can name its source.
- `null` means missing. Never coalesce a missing value to `0`.
- Do not add up things that cannot be added. Daily unique visitors do not sum to unique visitors.
- Demo data lives only in `src/demo` and always has `origin: 'demo'`. The interface labels it.
- Data read live from a service has `origin: 'live'`. What could not be read becomes a notice, never a zero.
- An import that changes, assumes or rejects anything must add an issue to its report.

**Security**
- No secret in frontend code or in any `VITE_` variable. Those are public.
- Provider credentials are used on the server only.
- Every new table gets Row Level Security and a test that a stranger cannot read it.
- Show file content as text, never as HTML.

**Honesty of the interface**
- Do not show a control that does nothing. Do not show an integration as connected when it is not.

## Architecture

- `src/data` imports nothing from React, Three.js or the DOM.
- Connectors live in `src/data/sources` and reach the network only through the `http` they are given.
- The scene never knows a service. A connector describes its data in an `EntityView`, and the universe reads that.
- `src/universe/model` is pure and tested. `src/universe/scene` only draws.
- Features do not import each other. Shared pieces go to `src/ui` or `src/state`.
- Keep a file to one responsibility. Around 250 lines is a signal to split.
- Add a dependency only when it replaces meaningful work, and record why.

## 3D

- A new object must represent a record, a metric or a relationship. If you cannot write its line in
  the "Visual grammar" table, do not add it.
- Many similar things are one instanced mesh or one points object.
- Do not allocate inside `useFrame`. Do not set React state every frame.
- Anything reachable in 3D must also be reachable by keyboard outside the canvas.
- Respect `prefers-reduced-motion`.
- Test on the `low` quality level as well as `high` (`?quality=low`).

## Code

- Strict TypeScript, no `any`. Named exports. Function components.
- Colors, type and spacing come from the tokens in `src/styles/index.css`.
- Comments explain why, not what.
- Test the data layer and layouts with Vitest. Test flows in a browser before calling them done.

## Definition of done

1. `npm run check` passes (types, tests, build).
2. The feature was used in a real browser, with no console errors.
3. Loading, empty, error and missing-data states exist.
4. It works at 390 px wide and at 1440 px wide.
5. `PROJECT_STATUS.md` is updated.

## End of a session

Leave a handoff in `PROJECT_STATUS.md`: completed features, architecture changes, files touched,
remaining work, known bugs and the next recommended action.
