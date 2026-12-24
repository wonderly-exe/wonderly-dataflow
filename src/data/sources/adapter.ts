import type { HttpClient } from '../net/http'
import type { SeriesPoint } from '../query'
import type { Dataset } from '../types'

export type SourceStatus = 'ready' | 'planned'

export interface SourceInfo {
  id: string
  name: string
  status: SourceStatus
  summary: string
  /** What the owner has to provide before it can be built or connected. */
  needs?: string
}

/** What a connector gets from the application. Connectors never touch the network or storage directly. */
export interface LoadContext {
  http: HttpClient
  signal?: AbortSignal
  onProgress?: (stage: string) => void
  /** Accept saved answers younger than this many milliseconds. `0` asks the service again. */
  maxAge: number
}

/** A way in that ends in one checked `Dataset`: a file, a REST endpoint, a public dataset. */
export interface DatasetConnector<Input> {
  info: SourceInfo
  load(input: Input, context: LoadContext): Promise<Dataset>
}

/** A way in that brings a small world of related records, such as an account with its repositories. */
export interface WorldConnector {
  info: SourceInfo
  /** Cleans what a person typed. Throws a `SourceError` that says what is wrong with it. */
  parseInput(text: string): string
  load(input: string, context: LoadContext): Promise<Snapshot>
  /** More about one object, read only when someone selects it. */
  loadDetail(snapshot: Snapshot, key: string, context: LoadContext): Promise<EntityDetail>
}

/** Everything one load of a `WorldConnector` brought back. */
export interface Snapshot {
  id: string
  connector: string
  input: string
  title: string
  /** The service it came from, as people call it. */
  service: string
  url: string
  image?: string
  about: string | null
  facts: [label: string, value: string][]
  datasets: Dataset[]
  view: EntityView
  /** Time of the oldest answer used. */
  fetchedAt: number
  staleReason: string | null
  /** What could not be read, or was cut off, in plain words. */
  notices: string[]
}

/**
 * The visualization mapping of a snapshot: which column plays which part in the scene. The universe
 * reads only this, so a new connector needs no change in the 3D code.
 */
export interface EntityView {
  /** Id of the dataset in which each row is one object. */
  entities: string
  key: string
  label: string
  description: string
  url: string
  /** Objects gather around their category. */
  category: string
  categoryMissing: string
  /** Number behind the core, and number behind the ring. */
  size: string
  reach: string
  start: string
  end: string
  /** Boolean column of objects that are left out unless asked for. */
  secondary: { column: string; label: string }
  /** Columns that the information panel lists. */
  facts: string[]
  /** Dated records that belong to the objects. `null` when they could not be read: unknown, not zero. */
  events: { dataset: string; entity: string; time: string } | null
  nouns: {
    entity: [one: string, many: string]
    category: [one: string, many: string]
    size: [one: string, many: string]
    reach: [one: string, many: string]
    event: [one: string, many: string]
    start: string
    end: string
  }
}

export interface EntityDetail {
  shares: { title: string; items: { key: string; value: number }[] } | null
  series: { title: string; unit: string; points: SeriesPoint[] } | null
  notices: string[]
}
