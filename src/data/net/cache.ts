import { openDB, type IDBPDatabase } from 'idb'
import type { CacheEntry, ResponseCache } from './http'

const KEEP_FOR = 7 * 86_400_000
const KEEP_AT_MOST = 80

/** Kept apart from the imported datasets, so that clearing saved answers can never delete someone's files. */
let database: Promise<IDBPDatabase> | undefined
const open = (): Promise<IDBPDatabase> =>
  (database ??= openDB('dataflow-responses', 1, {
    upgrade(db) {
      db.createObjectStore('responses', { keyPath: 'url' }).createIndex('fetchedAt', 'fetchedAt')
    },
  }))

export const browserCache: ResponseCache = {
  get: async (url) => (await open()).get('responses', url) as Promise<CacheEntry | undefined>,
  async set(entry) {
    const tx = (await open()).transaction('responses', 'readwrite')
    await tx.store.put(entry)
    let extra = (await tx.store.count()) - KEEP_AT_MOST
    for (let cursor = await tx.store.index('fetchedAt').openCursor(); cursor; cursor = await cursor.continue()) {
      if (extra <= 0 && (cursor.key as number) > entry.fetchedAt - KEEP_FOR) break
      await cursor.delete()
      extra--
    }
    await tx.done
  },
}

export const memoryCache = (): ResponseCache => {
  const entries = new Map<string, CacheEntry>()
  return { get: async (url) => entries.get(url), set: async (entry) => void entries.set(entry.url, entry) }
}
