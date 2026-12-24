import { Orbit } from 'lucide-react'
import { useLocation } from 'wouter'
import { useStore } from '../../state/useStore'
import type { Dataset, SemanticMapping } from '../../data/types'

const PARTS: { part: keyof SemanticMapping; label: string; none: string; types: string[] }[] = [
  { part: 'measure', label: 'Size', none: 'Count the rows', types: ['number'] },
  { part: 'time', label: 'Ring (time)', none: 'No dates', types: ['date'] },
  { part: 'branch', label: 'Lanes', none: 'None', types: ['text', 'boolean'] },
  { part: 'flow', label: 'Incoming streams', none: 'None', types: ['text', 'boolean'] },
]

/** Decides what each column becomes in the universe. */
export function MappingPanel({ dataset }: { dataset: Dataset }) {
  const updateMapping = useStore((s) => s.updateMapping)
  const toggle = useStore((s) => s.toggleInUniverse)
  const shown = useStore((s) => s.projects.some((p) => p.datasetId === dataset.id)) || dataset.origin === 'demo'
  const [, navigate] = useLocation()
  return (
    <section aria-label="In the universe" className="rounded-xl border border-line bg-surface p-4">
      <h2 className="font-semibold">In the universe</h2>
      <p className="mt-0.5 text-sm text-mute">What each column becomes in 3D and in the workspace.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
        {PARTS.map(({ part, label, none, types }) => (
          <label key={part} className="grid gap-1 text-sm text-soft">
            {label}
            <select id={`map-${part}`} className="field" disabled={dataset.origin === 'demo'} value={dataset.mapping[part] ?? ''} onChange={(e) => updateMapping(dataset.id, { ...dataset.mapping, [part]: e.target.value || null })}>
              <option value="">{none}</option>
              {dataset.columns.filter((c) => types.includes(c.type)).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {shown && (
          <button type="button" className="btn btn-primary" onClick={() => navigate(`/project/${dataset.id}`)}>
            <Orbit className="size-4" aria-hidden /> Open in 3D
          </button>
        )}
        {dataset.origin === 'import' && <button type="button" className="btn" onClick={() => toggle(dataset)}>{shown ? 'Take out' : 'Place in the universe'}</button>}
      </div>
    </section>
  )
}
