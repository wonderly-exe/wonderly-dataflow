import { Check, ChevronDown, Database, FlaskConical, GitBranch, Plus, RefreshCw, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatMoment } from '../../data/format'
import type { Snapshot } from '../../data/sources/adapter'
import { connectWorld } from '../../state/connect'
import { useSnapshot, useStore, type ActiveSource } from '../../state/useStore'
import { DemoTag } from '../../ui/DemoTag'

const Avatar = ({ snapshot }: { snapshot: Snapshot }) => {
  const [failed, setFailed] = useState(false)
  if (!snapshot.image || failed) return <GitBranch className="size-5 text-signal" aria-hidden />
  return <img src={snapshot.image} alt="" className="size-7 rounded-full" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
}

interface Choice {
  id: ActiveSource
  title: string
  detail: string
  icon: ReactNode
}

/** Says which source is on screen, and changes it without leaving the scene. */
export function SourceSwitcher() {
  const active = useStore((s) => s.active)
  const snapshots = useStore((s) => s.snapshots)
  const count = useStore((s) => s.projects.length)
  const connecting = useStore((s) => s.connecting)
  const failure = useStore((s) => s.failure)
  const dialog = useStore((s) => s.connectOpen !== null)
  const { activate, removeSnapshot, set } = useStore.getState()
  const snapshot = useSnapshot()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent): void => void (!box.current?.contains(e.target as Node) && setOpen(false))
    const escape = (e: KeyboardEvent): void => void (e.key === 'Escape' && setOpen(false))
    addEventListener('pointerdown', outside)
    addEventListener('keydown', escape)
    return () => {
      removeEventListener('pointerdown', outside)
      removeEventListener('keydown', escape)
    }
  }, [open])

  const choices: Choice[] = [
    ...snapshots.map((s) => ({ id: s.id, title: s.title, detail: `${s.service}, @${s.input}`, icon: <Avatar snapshot={s} /> })),
    { id: 'mine', title: 'My data', detail: count ? `${count} ${count === 1 ? 'dataset' : 'datasets'}` : 'Nothing added yet', icon: <Database className="size-5 text-signal" aria-hidden /> },
    { id: 'demo', title: 'Demo projects', detail: 'Generated records', icon: <FlaskConical className="size-5 text-amber" aria-hidden /> },
  ]
  const current = choices.find((c) => c.id === active) ?? choices.at(-1)!
  return (
    <div ref={box} className="pointer-events-auto relative md:w-72">
      <button
        type="button" aria-expanded={open} aria-label={`Data source: ${current.title}. Change it`} onClick={() => setOpen(!open)}
        className="panel flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:border-mute"
      >
        <span className="grid size-7 shrink-0 place-items-center">{current.icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{current.title}</span>
          <span className="mt-0.5 flex items-center gap-2 text-sm text-mute">
            <span className="truncate">{snapshot ? `@${snapshot.input}` : current.detail}</span>
            <span className="ml-auto shrink-0"><DemoTag origin={active === 'demo' ? 'demo' : snapshot ? 'live' : 'import'} /></span>
          </span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-mute transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {snapshot && (
        <p className="mt-1 flex items-center justify-between gap-2 px-1 text-sm text-mute">
          <span className={snapshot.staleReason ? 'text-alert' : ''} >
            {snapshot.staleReason ? `Saved copy from ${formatMoment(snapshot.fetchedAt)}. ${snapshot.staleReason}` : `${snapshot.service}, read ${formatMoment(snapshot.fetchedAt)}`}
          </span>
          <button
            type="button" disabled={connecting !== null} className="inline-flex min-h-8 items-center gap-1.5 rounded px-1.5 hover:text-ink disabled:opacity-60"
            onClick={() => void connectWorld(snapshot.connector, snapshot.input, { refresh: true })}
          >
            <RefreshCw className={`size-3.5 ${connecting ? 'animate-spin' : ''}`} aria-hidden /> {connecting ? 'Reading' : 'Refresh'}
          </button>
        </p>
      )}
      {failure && snapshot && !dialog && <p role="alert" className="px-1 text-sm text-alert">{failure.message}</p>}

      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-2xl border border-line bg-surface p-2 shadow-2xl shadow-black/60">
          <ul className="max-h-72 overflow-y-auto">
            {choices.map((c) => (
              <li key={c.id} className="flex items-center">
                <button
                  type="button" aria-current={c.id === active ? 'true' : undefined} onClick={() => { activate(c.id); setOpen(false) }}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-left hover:bg-raised"
                >
                  <span className="grid size-7 shrink-0 place-items-center">{c.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="block truncate text-sm text-mute">{c.detail}</span>
                  </span>
                  {c.id === active && <Check className="size-4 text-signal" aria-hidden />}
                </button>
                {c.id !== 'mine' && c.id !== 'demo' && (
                  <button type="button" aria-label={`Remove ${c.title}`} className="grid size-9 shrink-0 place-items-center rounded-lg text-mute hover:bg-raised hover:text-ink" onClick={() => removeSnapshot(c.id)}><X className="size-4" /></button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="btn mt-2 w-full" onClick={() => { setOpen(false); set({ connectOpen: 'github' }) }}>
            <Plus className="size-4" aria-hidden /> Connect a source
          </button>
        </div>
      )}
    </div>
  )
}
