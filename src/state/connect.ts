import { browserCache } from '../data/net/cache'
import { SourceError, createHttp } from '../data/net/http'
import type { LoadContext } from '../data/sources/adapter'
import { DATASET_CONNECTORS, WORLD_CONNECTORS } from '../data/sources/registry'
import type { Dataset } from '../data/types'
import { DEMO, detailKey, useStore, type ActiveSource } from './useStore'

/** Answers this young are reused, which protects the hourly limit of public services. */
const FRESH = 15 * 60_000
const REMEMBERED = 'dataflow.sources'
const MAX_REMEMBERED = 6

const http = createHttp({
  fetch: (...args) => fetch(...args),
  cache: browserCache,
  onRate: (rate) => {
    if (rate.resource === 'core') useStore.setState({ rate })
  },
})

let running: AbortController | null = null

export function cancelConnect(): void {
  running?.abort()
  running = null
  useStore.setState({ connecting: null })
}

/** Runs one request at a time. A newer one replaces the older one, and a late answer is ignored. */
async function run(connector: string, maxAge: number, task: (context: LoadContext) => Promise<void>): Promise<boolean> {
  running?.abort()
  const controller = new AbortController()
  running = controller
  const current = (): boolean => running === controller
  useStore.setState({ connecting: { connector, stage: 'Connecting' }, failure: null })
  try {
    await task({
      http, maxAge, signal: controller.signal,
      onProgress: (stage) => {
        if (current()) useStore.setState({ connecting: { connector, stage } })
      },
    })
    return current()
  } catch (error) {
    if (current() && !(error instanceof SourceError && error.kind === 'cancelled')) {
      const known = error instanceof SourceError
      useStore.setState({
        failure: { connector, kind: known ? error.kind : 'other', message: error instanceof Error ? error.message : 'The source could not be read.', retryAt: known ? error.retryAt : undefined },
      })
    }
    return false
  } finally {
    if (current()) {
      running = null
      useStore.setState({ connecting: null })
    }
  }
}

/** Reads a world, such as a GitHub account, and shows it. The current scene stays until the new one is ready. */
export const connectWorld = (connector: string, input: string, { refresh = false, saved = false } = {}): Promise<boolean> =>
  run(connector, refresh ? 0 : saved ? Infinity : FRESH, async (context) => {
    const source = WORLD_CONNECTORS[connector]!
    const snapshot = await source.load(source.parseInput(input), context)
    if (context.signal?.aborted) return
    useStore.getState().addSnapshot(snapshot)
  })

/** Reads a dataset from an address and adds it to the person's own data. Returns its id. */
export async function connectDataset(connector: string, input: unknown, replace?: Dataset): Promise<string | null> {
  let id: string | null = null
  await run(connector, replace ? 0 : FRESH, async (context) => {
    const dataset = await DATASET_CONNECTORS[connector]!.load(input as never, context)
    if (context.signal?.aborted) return
    // The same address again is a refresh of the same data, not a second copy of it.
    const same = JSON.stringify(dataset.source.request)
    replace ??= useStore.getState().datasets.find((d) => d.source.request && JSON.stringify(d.source.request) === same)
    // The mapping a person chose survives a refresh while its columns still exist.
    const keys = new Set(dataset.columns.map((c) => c.key))
    const kept = replace && Object.values(replace.mapping).every((key) => key === null || keys.has(key))
    const next = replace ? { ...dataset, id: replace.id, name: replace.name, ...(kept ? { mapping: replace.mapping } : {}) } : dataset
    useStore.getState().addDataset(next)
    id = next.id
  })
  return id
}

const detailRequests = new Set<string>()

/** Reads more about one object the first time it is selected. */
export async function loadDetail(snapshotId: string, key: string, again = false): Promise<void> {
  const { snapshots, details, setDetail } = useStore.getState()
  const snapshot = snapshots.find((s) => s.id === snapshotId)
  const id = detailKey(snapshotId, key)
  if (!snapshot || detailRequests.has(id) || (details[id] && !again)) return
  detailRequests.add(id)
  setDetail(snapshotId, key, { status: 'loading' })
  try {
    const detail = await WORLD_CONNECTORS[snapshot.connector]!.loadDetail(snapshot, key, { http, maxAge: 4 * FRESH })
    const empty = !detail.shares && !detail.series
    setDetail(snapshotId, key, empty ? { status: 'failed', message: detail.notices.join(' ') } : { status: 'ready', detail })
  } catch (error) {
    setDetail(snapshotId, key, { status: 'failed', message: error instanceof Error ? error.message : 'The details could not be read.' })
  } finally {
    detailRequests.delete(id)
  }
}

interface Remembered {
  active: ActiveSource
  worlds: { connector: string; input: string }[]
}

/** Keeps which sources were open. Their data is in the response cache, not here. */
function rememberSources(): void {
  useStore.subscribe((state, before) => {
    if (state.active === before.active && state.snapshots === before.snapshots) return
    const value: Remembered = { active: state.active, worlds: state.snapshots.slice(0, MAX_REMEMBERED).map(({ connector, input }) => ({ connector, input })) }
    try {
      localStorage.setItem(REMEMBERED, JSON.stringify(value))
    } catch {
      // Without storage the next visit starts with the demo.
    }
  })
}

function readRemembered(): Remembered | null {
  try {
    const value = JSON.parse(localStorage.getItem(REMEMBERED) ?? 'null') as Partial<Remembered> | null
    if (!value || typeof value.active !== 'string' || !Array.isArray(value.worlds)) return null
    return { active: value.active, worlds: value.worlds.filter((w) => typeof w?.input === 'string' && w.connector in WORLD_CONNECTORS) }
  } catch {
    return null
  }
}

/** Brings back the sources of the last visit from their saved answers, oldest first so that the order stays. */
async function restoreSources(): Promise<void> {
  const remembered = readRemembered()
  await useStore.getState().loadSaved()
  if (!remembered) return
  for (const world of remembered.worlds.toReversed()) {
    const done = await connectWorld(world.connector, world.input, { saved: true })
    // Someone who asked for a source in the meantime comes before the last visit.
    if (!done && running) return
  }
  const { snapshots, datasets, activate } = useStore.getState()
  if (remembered.active === 'demo' || (remembered.active === 'mine' && datasets.length) || snapshots.some((s) => s.id === remembered.active)) activate(remembered.active)
}

/** Which source holds a project, so that a link to it works whatever is on screen. */
export function sourceOfProject(id: string): ActiveSource | null {
  if (DEMO.projects.some((p) => p.id === id)) return 'demo'
  return useStore.getState().projects.some((p) => p.id === id) ? 'mine' : null
}

/** Called once when the application starts. What is remembered may only change after it was read. */
export const startSources = (): void => void restoreSources().finally(rememberSources)
