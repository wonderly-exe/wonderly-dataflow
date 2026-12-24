# DATAFLOW

Turn your data into something you can explore. DATAFLOW draws datasets as a 3D universe in which every
point of light is one row, and pairs it with exact 2D analytics.

## Run it

You need Node.js 22.12 or newer (`node -v`).

```bash
git clone https://github.com/wonderly-exe/wonderly-dataflow
cd wonderly-dataflow
npm install
npm run dev
```

Open the address it prints, usually http://localhost:5173. No account, key or `.env` file is needed.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and reloads on change |
| `npm run check` | Types, tests and production build |
| `npm run build` | Writes the static site to `dist/` |
| `npm run preview` | Serves `dist/` locally |

## Deploy it

`dist/` is a static site with relative paths and needs no server rules. On Cloudflare Pages, Vercel or
Netlify use the build command `npm run build` and the output folder `dist`.

## Options

- `?quality=low`, `?quality=balanced` or `?quality=high` in the address fixes the graphics level.
  Without it the app starts at balanced and steps down by itself on slow hardware.
- `VITE_ROUTER=memory npm run build` keeps the route out of the address, for hosts that embed the page.

## Data

- The projects you see first are **demo data**: fictional, generated and labelled.
- **GitHub**: open the data source menu, choose Connect a source and enter any public username. No token is
  needed. GitHub allows 60 requests an hour from one network, and answers are reused for 15 minutes.
- **REST API and public data**: the same dialog reads any address that needs no key and allows web pages.
- Files you import are read and stored in your browser. Nothing is uploaded.
- Accounts and cloud storage are not built yet. The database schema for them is in `supabase/`.

## Documents

[Context](PROJECT_CONTEXT.md), [development instructions](PROJECT_INSTRUCTIONS.md), [status and handoff](PROJECT_STATUS.md)
