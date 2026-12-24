import { useMemo } from 'react'
import { create } from 'zustand'
import type { FailureKind, RateLimit } from '../data/net/http'
import type { EntityDetail, Snapshot } from '../data/sources/adapter'
import { browserStore } from '../data/store/datasetStore'
import type { Dataset, Project, SemanticMapping } from '../data/types'
import { createDemo } from '../demo/generate'
import { buildEntityUniverse, type EntityOptions, type EntityUniverse } from '../universe/model/entities'
import { buildUniverse, type UniverseModel } from '../universe/model/system'

export type Perspective = 'constellation' | 'timeline' | 'flow'
export type Quality = 'low' | 'balanced' | 'high'

/** A mark in the universe. `index` points into the model array of that kind. */
export type Mark =
  | { kind: 'system'; system: number }
  | { kind: 'day'; system: number; index: number }
  | { kind: 'branch'; system: number; index: number }
  | { kind: 'hub'; index: number }

export interface DayRange {
  from: number
  to: number
}

/** What the universe shows: the demo, everything the person added, or the id of one snapshot. */
export type ActiveSource = 'demo' | 'mine' | (string & {})
export type ConnectTab = 'github' | 'rest' | 'public' | 'file'

export type DetailState = { status: 'loading' } | { status: 'ready'; detail: EntityDetail } | { status: 'failed'; message: string }

export interface ConnectFailure {
  /** The connector that failed, so that the message appears beside its own form. */
  connector: string
  kind: FailureKind | 'other'
  message: string
  retryAt?: number | undefined
}

export interface State {
  /** Files, addresses and public datasets that the person added. Demo datasets are kept apart. */
  datasets: Dataset[]
  projects: Project[]
  snapshots: Snapshot[]
  active: ActiveSource
  universe: UniverseModel | EntityUniverse
  entityOptions: EntityOptions
  /** By snapshot id and object key. */
  details: Record<string, DetailState>
  /** The request that is running, and what it is doing. One at a time. */
  connecting: { connector: string; stage: string } | null
  failure: ConnectFailure | null
  /** What the service last said about its hourly limit. */
  rate: RateLimit | null
  connectOpen: ConnectTab | null
  perspective: Perspective
  flat: boolean
  hover: Mark | null
  selection: Mark | null
  /** Days shown in the open workspace. The scene dims the days outside it. */
  range: DayRange | null
  quality: Quality
  /** True once a person chose the quality. The automatic adjustment then stays out of the way. */
  qualityLocked: boolean
  storageWarning: string | null
  paletteOpen: boolean
}

interface Actions {
  loadSaved(): Promise<void>
  addDataset(dataset: Dataset): void
  removeDataset(id: string): void
  updateMapping(id: string, mapping: SemanticMapping): void
  toggleInUniverse(dataset: Dataset): void
  activate(source: ActiveSource): void
  addSnapshot(snapshot: Snapshot): void
  removeSnapshot(id: string): void
  setDetail(snapshot: string, key: string, detail: DetailState): void
  setEntityOptions(options: Partial<EntityOptions>): void
  setPerspective(perspective: Perspective): void
  set(partial: Partial<State>): void
}

export const DEMO = createDemo()
export const DEMO_UNIVERSE = buildUniverse(DEMO.projects, DEMO.datasets, 'demo')
export const DEFAULT_OPTIONS: EntityOptions = { order: 'size', includeSecondary: false }

const requested = new URLSearchParams(location.search).get('quality')
const initialQuality: Quality = requested === 'low' || requested === 'high' ? requested : 'balanced'

export const detailKey = (snapshot: string, key: string): string => `${snapshot}/${key}`

function universeFor(state: Pick<State, 'active' | 'projects' | 'datasets' | 'snapshots' | 'entityOptions' | 'details'>): UniverseModel | EntityUniverse {
  if (state.active === 'demo') return DEMO_UNIVERSE
  const snapshot = state.snapshots.find((s) => s.id === state.active)
  if (!snapshot) return buildUniverse(state.projects, state.datasets, 'mine')
  const prefix = detailKey(snapshot.id, '')
  const details = new Map(
    Object.entries(state.details).flatMap(([id, d]) => (d.status === 'ready' && id.startsWith(prefix) ? [[id.slice(prefix.length), d.detail] as const] : [])),
  )
  return buildEntityUniverse(snapshot, state.entityOptions, details)
}

const STORAGE_FAILED = 'This browser did not allow DATAFLOW to save the dataset. It will be gone when you close the page.'

export const useStore = create<State & Actions>()((set, get) => {
  const rebuild = (partial: Partial<State>): void => {
    const next = { ...get(), ...partial }
    // Marks are positions in the old model, so they cannot outlive it.
    set({ ...partial, universe: universeFor(next), hover: null, selection: null })
  }
  const persist = (task: Promise<void>): void => {
    task.catch(() => set({ storageWarning: STORAGE_FAILED }))
  }
  const asProject = (d: Dataset): Project => ({
    id: d.id, name: d.name, origin: d.origin, datasetId: d.id, description: `${d.source.request ? 'Read from' : 'Imported from'} ${d.source.label}`,
  })

  return {
    datasets: [],
    projects: [],
    snapshots: [],
    active: 'demo',
    universe: DEMO_UNIVERSE,
    entityOptions: DEFAULT_OPTIONS,
    details: {},
    connecting: null,
    failure: null,
    rate: null,
    connectOpen: null,
    perspective: 'constellation',
    flat: false,
    hover: null,
    selection: null,
    range: null,
    quality: initialQuality,
    qualityLocked: requested !== null,
    storageWarning: null,
    paletteOpen: false,

    async loadSaved() {
      try {
        const stored = await browserStore.list()
        // Read after the wait: another call may have added them in the meantime.
        const known = new Set(get().datasets.map((d) => d.id))
        const saved = stored.filter((d) => !known.has(d.id))
        if (saved.length) rebuild({ datasets: [...get().datasets, ...saved], projects: [...get().projects, ...saved.map(asProject)] })
      } catch {
        // Nothing saved can be read. Imports still work for this visit, and saving reports its own failure.
      }
    },
    addDataset(dataset) {
      const { datasets, projects } = get()
      // Reading the same source again replaces its records and keeps its place.
      const known = datasets.some((d) => d.id === dataset.id)
      rebuild({
        active: 'mine',
        datasets: known ? datasets.map((d) => (d.id === dataset.id ? dataset : d)) : [...datasets, dataset],
        projects: projects.some((p) => p.id === dataset.id) ? projects.map((p) => (p.id === dataset.id ? asProject(dataset) : p)) : [...projects, asProject(dataset)],
      })
      persist(browserStore.save(dataset))
    },
    removeDataset(id) {
      rebuild({ datasets: get().datasets.filter((d) => d.id !== id), projects: get().projects.filter((p) => p.datasetId !== id) })
      persist(browserStore.remove(id))
    },
    updateMapping(id, mapping) {
      const datasets = get().datasets.map((d) => (d.id === id ? { ...d, mapping } : d))
      rebuild({ datasets })
      const changed = datasets.find((d) => d.id === id)
      if (changed) persist(browserStore.save(changed))
    },
    toggleInUniverse(dataset) {
      const { projects } = get()
      const shown = projects.some((p) => p.datasetId === dataset.id)
      rebuild({ projects: shown ? projects.filter((p) => p.datasetId !== dataset.id) : [...projects, asProject(dataset)] })
    },
    activate(source) {
      if (source !== get().active) rebuild({ active: source, range: null, entityOptions: DEFAULT_OPTIONS })
    },
    addSnapshot(snapshot) {
      const { snapshots, details, active, entityOptions } = get()
      const prefix = detailKey(snapshot.id, '')
      rebuild({
        active: snapshot.id,
        snapshots: [snapshot, ...snapshots.filter((s) => s.id !== snapshot.id)],
        details: Object.fromEntries(Object.entries(details).filter(([id]) => !id.startsWith(prefix))),
        entityOptions: active === snapshot.id ? entityOptions : DEFAULT_OPTIONS,
      })
    },
    removeSnapshot(id) {
      rebuild({ snapshots: get().snapshots.filter((s) => s.id !== id), active: get().active === id ? 'demo' : get().active })
    },
    setDetail(snapshot, key, detail) {
      const details = { ...get().details, [detailKey(snapshot, key)]: detail }
      // Detail adds links and never moves an object, so what is selected stays selected.
      if (detail.status === 'ready' && get().active === snapshot) set({ details, universe: universeFor({ ...get(), details }) })
      else set({ details })
    },
    setEntityOptions(options) {
      rebuild({ entityOptions: { ...get().entityOptions, ...options } })
    },
    setPerspective(perspective) {
      set({ perspective, hover: null })
    },
    set(partial) {
      set(partial)
    },
  }
})

/** The snapshot on screen, if the active source is one. */
export const useSnapshot = (): Snapshot | undefined => useStore((s) => s.snapshots.find((x) => x.id === s.active))
export const isEntityUniverse = (model: UniverseModel): model is EntityUniverse => model.kind === 'entities'

/** Every dataset that can be opened in the Explorer, newest first and the demo last. */
export function useAllDatasets(): Dataset[] {
  const datasets = useStore((s) => s.datasets)
  const snapshots = useStore((s) => s.snapshots)
  return useMemo(() => [...snapshots.flatMap((s) => s.datasets), ...datasets.toReversed(), ...DEMO.datasets], [datasets, snapshots])
}
