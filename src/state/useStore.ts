import { create } from 'zustand'
import type { Dataset, Project, SemanticMapping } from '../data/types'
import { browserStore } from '../data/store/datasetStore'
import { createDemo } from '../demo/generate'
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

interface State {
  datasets: Dataset[]
  projects: Project[]
  universe: UniverseModel
  perspective: Perspective
  flat: boolean
  hover: Mark | null
  selection: Mark | null
  /** Days shown in the open workspace. The scene dims the days outside it. */
  range: DayRange | null
  quality: Quality
  /** True once a person chose the quality. The automatic adjustment then stays out of the way. */
  qualityLocked: boolean
  showDemo: boolean
  storageWarning: string | null
  paletteOpen: boolean
}

interface Actions {
  loadSaved(): Promise<void>
  addDataset(dataset: Dataset): void
  removeDataset(id: string): void
  updateMapping(id: string, mapping: SemanticMapping): void
  toggleInUniverse(dataset: Dataset): void
  setPerspective(perspective: Perspective): void
  set(partial: Partial<State>): void
}

const demo = createDemo()
const requested = new URLSearchParams(location.search).get('quality')
const initialQuality: Quality = requested === 'low' || requested === 'high' ? requested : 'balanced'

const visible = (state: Pick<State, 'projects' | 'datasets' | 'showDemo'>): UniverseModel =>
  buildUniverse(state.projects.filter((p) => state.showDemo || p.origin !== 'demo'), state.datasets)

const STORAGE_FAILED = 'This browser did not allow DATAFLOW to save the dataset. It will be gone when you close the page.'

export const useStore = create<State & Actions>()((set, get) => {
  const rebuild = (partial: Partial<State>): void => {
    const next = { ...get(), ...partial }
    // Marks are indexes into the old model, so they cannot outlive it.
    set({ ...partial, universe: visible(next), hover: null, selection: null })
  }
  const persist = (task: Promise<void>): void => {
    task.catch(() => set({ storageWarning: STORAGE_FAILED }))
  }
  const asProject = (d: Dataset): Project => ({
    id: d.id, name: d.name, origin: d.origin, datasetId: d.id, description: `Imported from ${d.source.label}`,
  })

  return {
    ...demo,
    universe: buildUniverse(demo.projects, demo.datasets),
    perspective: 'constellation',
    flat: false,
    hover: null,
    selection: null,
    range: null,
    quality: initialQuality,
    qualityLocked: requested !== null,
    showDemo: true,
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
      rebuild({ datasets: [...get().datasets, dataset], projects: [...get().projects, asProject(dataset)] })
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
      if (changed?.origin === 'import') persist(browserStore.save(changed))
    },
    toggleInUniverse(dataset) {
      const { projects } = get()
      const shown = projects.some((p) => p.datasetId === dataset.id)
      rebuild({ projects: shown ? projects.filter((p) => p.datasetId !== dataset.id) : [...projects, asProject(dataset)] })
    },
    setPerspective(perspective) {
      set({ perspective, hover: null })
    },
    set(partial) {
      if ('showDemo' in partial) rebuild(partial)
      else set(partial)
    },
  }
})
