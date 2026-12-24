import type { Dataset } from '../types'

export type SourceStatus = 'ready' | 'planned'

/** Every way into DATAFLOW ends in the same place: a validated `Dataset`. */
export interface SourceInfo {
  id: string
  name: string
  status: SourceStatus
  summary: string
  /** What the owner has to provide before it can be built or connected. */
  needs?: string
}

export interface SourceAdapter<Input> {
  info: SourceInfo
  load(input: Input, onProgress?: (stage: string) => void): Promise<Dataset>
}
