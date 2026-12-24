import type { DatasetConnector, SourceInfo, WorldConnector } from './adapter'
import { fileSource } from './file'
import { github } from './github'
import { publicData } from './public'
import { rest } from './rest'

/** A new integration is registered here. Nothing in the interface or the scene names a connector. */
export const WORLD_CONNECTORS: Record<string, WorldConnector> = { github }
export const DATASET_CONNECTORS: Record<string, DatasetConnector<never>> = { rest, public: publicData }

/** `planned` sources have no code behind them. The interface must say so. */
export const SOURCES: SourceInfo[] = [
  github.info,
  fileSource.info,
  rest.info,
  publicData.info,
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
]
