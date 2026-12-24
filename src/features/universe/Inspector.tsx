import { X } from 'lucide-react'
import { useMemo } from 'react'
import { formatNumber, formatPercent } from '../../data/format'
import { useSnapshot, useStore } from '../../state/useStore'
import { DemoTag } from '../../ui/DemoTag'
import { EntityPanel } from './EntityPanel'
import { breakDown, describeMark } from './markInfo'

/** Details of the selected day, page or source. */
export function Inspector({ onOpen }: { onOpen?: (systemId: string) => void }) {
  const universe = useStore((s) => s.universe)
  const selection = useStore((s) => s.selection)
  const set = useStore((s) => s.set)
  const snapshot = useSnapshot()
  const parts = useMemo(() => (selection ? breakDown(universe, selection) : null), [universe, selection])
  const info = selection && describeMark(universe, selection)
  if (!info) return null
  if (snapshot && selection.kind === 'system') return <EntityPanel key={info.system!.id} snapshot={snapshot} system={info.system!} />
  const { system } = info
  const max = Math.max(...(parts?.items.map((i) => i.value ?? 0) ?? [0]), 1e-9)
  return (
    <section aria-label="Selection" className="panel pointer-events-auto w-full p-4 sm:w-80">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{info.title}</h2>
          <p className="text-sm text-mute">{info.subtitle}</p>
        </div>
        <button type="button" aria-label="Clear the selection" className="-m-1.5 grid size-10 shrink-0 place-items-center rounded-lg text-mute hover:bg-raised hover:text-ink" onClick={() => set({ selection: null })}>
          <X className="size-4" />
        </button>
      </div>
      <p className="mt-2 text-2xl font-semibold">{info.value ?? 'No data'}</p>
      {info.value === null && <p className="text-sm text-soft">Nothing was recorded, so the value is unknown.</p>}
      {info.note && <p className="text-sm text-soft">{info.note}</p>}
      {parts && parts.items.length > 0 && (
        <>
          <h3 className="mt-4 mb-1.5 text-sm text-mute">{parts.title}</h3>
          <ul className="grid gap-1.5 text-sm">
            {parts.items.map((i) => (
              <li key={i.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
                <span className="truncate">{i.key}</span>
                <span className="tabular-nums">{i.value === null ? 'no data' : parts.asShare ? formatPercent(i.value) : formatNumber(i.value)}</span>
                <span className="col-span-2 mt-0.5 block h-1 rounded-r bg-[#38a3dc]" style={{ width: `${((i.value ?? 0) / max) * 100}%` }} />
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-4 flex items-center justify-between gap-3">
        {system && onOpen && (
          <button type="button" className="btn" onClick={() => onOpen(system.id)}>
            Open {system.name}
          </button>
        )}
        <DemoTag origin={system?.origin ?? universe.systems[0]?.origin ?? 'import'} />
      </div>
    </section>
  )
}
