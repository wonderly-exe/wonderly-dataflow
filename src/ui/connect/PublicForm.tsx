import { useState } from 'react'
import { PUBLIC_DATASETS, type PublicDataset } from '../../data/sources/public'
import { connectDataset } from '../../state/connect'
import { useStore } from '../../state/useStore'
import { ConnectStatus } from './ConnectStatus'

function Entry({ entry, busy, onOpen }: { entry: PublicDataset; busy: boolean; onOpen: (query: string) => void }) {
  const [query, setQuery] = useState(entry.asks?.initial ?? '')
  return (
    <li className="border-t border-line py-4 first:border-0 first:pt-0">
      <form onSubmit={(e) => { e.preventDefault(); onOpen(query) }}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-semibold">{entry.name}</h3>
            <p className="text-sm text-soft">{entry.about}</p>
            <p className="text-sm text-mute">{entry.provider}</p>
          </div>
          <button type="submit" className="btn" disabled={busy}>Add<span className="sr-only"> {entry.name}</span></button>
        </div>
        {entry.asks && (
          <label className="mt-2 grid gap-1 text-sm">
            {entry.asks.label}
            <input id={`public-${entry.id}`} className="field" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
            <span className="text-mute">{entry.asks.hint}</span>
          </label>
        )}
      </form>
    </li>
  )
}

export function PublicForm({ onDone }: { onDone: (datasetId: string) => void }) {
  const busy = useStore((s) => s.connecting?.connector === 'public')
  const open = async (dataset: string, query: string): Promise<void> => {
    const id = await connectDataset('public', { dataset, query })
    if (id) onDone(id)
  }
  return (
    <>
      <ul>{PUBLIC_DATASETS.map((d) => <Entry key={d.id} entry={d} busy={busy} onOpen={(query) => void open(d.id, query)} />)}</ul>
      <ConnectStatus connector="public" />
    </>
  )
}
