import { useLocation } from 'wouter'
import { SOURCES } from '../../data/sources/registry'
import { useStore, type ConnectTab } from '../../state/useStore'
import { DropZone } from '../../ui/DropZone'

/** The tab of the connect dialog that belongs to a source. Files are imported right here. */
const TAB: Record<string, ConnectTab> = { github: 'github', rest: 'rest', public: 'public' }

export function SourcesPage() {
  const [, navigate] = useLocation()
  const activate = useStore((s) => s.activate)
  const set = useStore((s) => s.set)
  return (
    <div className="pointer-events-auto h-full overflow-y-auto bg-space px-4 pt-24 pb-16 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <h1 className="display text-[clamp(2rem,4vw,3rem)]">Data sources</h1>
        <p className="mt-3 max-w-[60ch] text-soft">Every source ends in the same place: a checked dataset with a report of what was read, changed or refused.</p>
        <ul className="mt-8">
          {SOURCES.map((s) => (
            <li key={s.id} className="grid gap-x-8 gap-y-2 border-t border-line py-6 sm:grid-cols-[14rem_1fr]">
              <div>
                <h2 className="text-lg font-semibold">{s.name}</h2>
                <p className={`text-sm ${s.status === 'ready' ? 'text-signal' : 'text-mute'}`}>{s.status === 'ready' ? 'Ready' : 'Not built yet'}</p>
              </div>
              <div className="min-w-0">
                <p className="text-soft">{s.summary}</p>
                {s.needs && <p className="mt-1 text-sm text-mute">Needs: {s.needs}</p>}
                {s.id === 'file' && <div className="mt-4 max-w-md"><DropZone compact onDone={(id) => navigate(`/explorer/${id}`)} /></div>}
                {TAB[s.id] && <button type="button" className="btn mt-4" onClick={() => set({ connectOpen: TAB[s.id]! })}>Connect<span className="sr-only"> {s.name}</span></button>}
              </div>
            </li>
          ))}
          <li className="grid gap-x-8 gap-y-2 border-t border-line py-6 sm:grid-cols-[14rem_1fr]">
            <h2 className="text-lg font-semibold">Demo projects</h2>
            <div>
              <p className="text-soft">Fictional projects with generated records. They are a source of their own and never mix with real data.</p>
              <button type="button" className="btn mt-4" onClick={() => { activate('demo'); navigate('/universe') }}>Show the demo</button>
            </div>
          </li>
        </ul>
      </div>
    </div>
  )
}
