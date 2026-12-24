import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAllDatasets, useStore, type Mark, type Perspective } from '../../state/useStore'

interface Command {
  id: string
  label: string
  hint: string
  run: () => void
}

const PERSPECTIVES: Perspective[] = ['constellation', 'timeline', 'flow']

export function CommandPalette({ onOpen }: { onOpen: (systemId: string) => void }) {
  const open = useStore((s) => s.paletteOpen)
  const set = useStore((s) => s.set)
  const universe = useStore((s) => s.universe)
  const datasets = useAllDatasets()
  const snapshots = useStore((s) => s.snapshots)
  const [, navigate] = useLocation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        set({ paletteOpen: !useStore.getState().paletteOpen })
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [set])

  useEffect(() => {
    if (open) {
      setText('')
      setActive(0)
      dialog.current?.showModal()
    } else dialog.current?.close()
  }, [open])

  const commands = useMemo((): Command[] => {
    const select = (mark: Mark) => (): void => {
      navigate('/universe')
      set({ selection: mark, flat: false })
    }
    const entities = universe.kind === 'entities'
    const show = (source: string) => (): void => {
      useStore.getState().activate(source)
      navigate('/universe')
    }
    return [
      ...universe.systems.map((s) => ({ id: `s-${s.id}`, label: s.name, hint: entities ? 'In the universe' : 'Project', run: () => {
        if (entities) navigate('/universe')
        onOpen(s.id)
      } })),
      ...PERSPECTIVES.map((p) => ({
        id: `p-${p}`, label: `Show the ${p}`, hint: 'Perspective',
        run: () => {
          navigate('/universe')
          set({ perspective: p, flat: false })
        },
      })),
      { id: 'c-github', label: 'Explore a GitHub account', hint: 'Connect', run: () => set({ connectOpen: 'github' }) },
      { id: 'c-rest', label: 'Connect a REST API', hint: 'Connect', run: () => set({ connectOpen: 'rest' }) },
      { id: 'c-public', label: 'Add a public dataset', hint: 'Connect', run: () => set({ connectOpen: 'public' }) },
      ...snapshots.map((s) => ({ id: `w-${s.id}`, label: s.title, hint: s.service, run: show(s.id) })),
      { id: 'w-mine', label: 'My data', hint: 'Source', run: show('mine') },
      { id: 'w-demo', label: 'Demo projects', hint: 'Source', run: show('demo') },
      { id: 'n-explorer', label: 'Import a file', hint: 'Explorer', run: () => navigate('/explorer') },
      { id: 'n-sources', label: 'Data sources', hint: 'Page', run: () => navigate('/sources') },
      ...universe.hubs.map((h, index) => ({ id: `h-${h.key}`, label: h.key, hint: universe.hubNoun, run: select({ kind: 'hub', index }) })),
      ...datasets.map((d) => ({ id: `d-${d.id}`, label: `${d.name} rows`, hint: 'Dataset', run: () => navigate(`/explorer/${d.id}`) })),
      ...universe.systems.flatMap((s, system) =>
        s.branches.map((b, index) => ({ id: `b-${s.id}-${b.key}`, label: b.key, hint: s.name, run: select({ kind: 'branch', system, index }) })),
      ),
    ]
  }, [universe, datasets, snapshots, navigate, set, onOpen])

  const needle = text.trim().toLowerCase()
  const found = commands.filter((c) => `${c.label} ${c.hint}`.toLowerCase().includes(needle)).slice(0, 9)
  const run = (command: Command | undefined): void => {
    if (!command) return
    set({ paletteOpen: false })
    command.run()
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Go to"
      onClose={() => set({ paletteOpen: false })}
      onClick={(e) => e.target === dialog.current && set({ paletteOpen: false })}
      className="mx-auto mt-[14vh] w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl shadow-black/60 backdrop:bg-space/70"
    >
      <input
        id="palette-input"
        autoFocus
        role="combobox"
        aria-expanded
        aria-controls="palette-list"
        aria-activedescendant={found[active] ? `cmd-${active}` : undefined}
        value={text}
        placeholder="Project, page, source or perspective"
        onChange={(e) => {
          setText(e.target.value)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((i) => Math.min(found.length - 1, i + 1))
          else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1))
          else if (e.key === 'Enter') run(found[active])
          else return
          e.preventDefault()
        }}
        className="h-14 w-full border-b border-line bg-transparent px-5 text-base outline-none placeholder:text-mute"
      />
      <ul id="palette-list" role="listbox" className="p-2">
        {found.map((c, i) => (
          <li key={c.id} id={`cmd-${i}`} role="option" aria-selected={i === active}>
            <button
              type="button"
              tabIndex={-1}
              onPointerMove={() => setActive(i)}
              onClick={() => run(c)}
              className={`flex min-h-11 w-full items-center justify-between gap-4 rounded-lg px-3 text-left ${i === active ? 'bg-line' : ''}`}
            >
              <span className="truncate">{c.label}</span>
              <span className="shrink-0 text-sm text-mute">{c.hint}</span>
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="px-3 py-4 text-mute">Nothing matches “{text}”.</li>}
      </ul>
    </dialog>
  )
}
