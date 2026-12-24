import type { SourceInfo } from './adapter'
import { fileSource } from './file'

/** `planned` sources have no code behind them. The interface must say so. */
export const SOURCES: SourceInfo[] = [
  fileSource.info,
  {
    id: 'ga4',
    name: 'Google Analytics 4',
    status: 'planned',
    summary: 'Daily visits, pages and sources through the Analytics Data API.',
    needs: 'A GA4 property and a service account that can read it. The key stays on the server.',
  },
  {
    id: 'firebase',
    name: 'Firebase Analytics',
    status: 'planned',
    summary: 'App and web events through the BigQuery export.',
    needs: 'A Firebase project with the BigQuery export turned on.',
  },
  {
    id: 'supabase',
    name: 'Supabase tables',
    status: 'planned',
    summary: 'Rows from your own Postgres tables.',
    needs: 'A Supabase project, and the tables you want to explore.',
  },
  {
    id: 'rest',
    name: 'Custom REST API',
    status: 'planned',
    summary: 'Any endpoint that returns a list of records as JSON.',
    needs: 'The endpoint, how it authenticates and a sample response.',
  },
]
