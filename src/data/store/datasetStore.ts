import { openDB } from 'idb'
import type { Dataset } from '../types'

/** Where imported datasets live. A Supabase implementation will replace this one for signed-in users. */
export interface DatasetStore {
  list(): Promise<Dataset[]>
  save(dataset: Dataset): Promise<void>
  remove(id: string): Promise<void>
}

const open = () =>
  openDB('dataflow', 1, {
    upgrade(db) {
      db.createObjectStore('datasets', { keyPath: 'id' })
    },
  })

export const browserStore: DatasetStore = {
  list: async () => (await open()).getAll('datasets') as Promise<Dataset[]>,
  save: async (dataset) => {
    await (await open()).put('datasets', dataset)
  },
  remove: async (id) => {
    await (await open()).delete('datasets', id)
  },
}
