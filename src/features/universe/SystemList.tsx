import { Link } from 'wouter'
import { formatCompact, formatDay, formatNumber } from '../../data/format'
import { isEntityUniverse, useSnapshot, useStore } from '../../state/useStore'

/** Which objects are drawn, in which order, and what the source could not tell. */
function EntityControls() {
  const model = useStore((s) => s.universe)
  const options = useStore((s) => s.entityOptions)
  const setOptions = useStore((s) => s.setEntityOptions)
  const snapshot = useSnapshot()
  if (!snapshot || !isEntityUniverse(model)) return null
  const { nouns, secondary } = snapshot.view
  const shown = model.systems.length
  return (
    <div className="mb-1 grid gap-2 px-1 text-sm text-mute">
      <p>
        {shown < model.matching ? `${formatNumber(shown)} of ${formatNumber(model.matching)} ${nouns.entity[1]}` : `${formatNumber(shown)} ${shown === 1 ? nouns.entity[0] : nouns.entity[1]}`}.{' '}
        <Link href={`/explorer/${snapshot.view.entities}`} className="text-ink underline decoration-mute underline-offset-4 hover:decoration-ink">See every row</Link>
      </p>
      {model.sizeless && shown > 0 && <p className="hidden md:block">None has any {nouns.size[1]} yet, so all cores have the same size. The list shows the {nouns.end}.</p>}
      {shown > 1 && (
        <div className="hidden flex-wrap items-center gap-x-4 gap-y-1 md:flex">
          {!model.sizeless && <label className="flex items-center gap-2">
            First
            <select id="entity-order" className="field min-h-9" value={options.order} onChange={(e) => setOptions({ order: e.target.value === 'recent' ? 'recent' : 'size' })}>
              <option value="size">most {nouns.size[1]}</option>
              <option value="recent">newest {nouns.end}</option>
            </select>
          </label>}
          {model.secondaryCount > 0 && (
            <label className="flex min-h-9 items-center gap-2" title={`Include ${secondary.label}`}>
              <input id="entity-secondary" type="checkbox" className="size-4 accent-[#58cdf5]" checked={options.includeSecondary} onChange={(e) => setOptions({ includeSecondary: e.target.checked })} />
              With forks ({formatNumber(model.secondaryCount)})
            </label>
          )}
        </div>
      )}
      {snapshot.notices.length > 0 && (
        <details>
          <summary className="min-h-8 content-center text-soft">{snapshot.notices.length} {snapshot.notices.length === 1 ? 'note' : 'notes'} about this data</summary>
          <ul className="grid gap-1.5 pb-1 text-soft">{snapshot.notices.map((n) => <li key={n}>{n}</li>)}</ul>
        </details>
      )}
    </div>
  )
}

/** Every system of the scene as a list, for reading and for the keyboard. */
export function SystemList({ onOpen }: { onOpen: (systemId: string) => void }) {
  const model = useStore((s) => s.universe)
  const selection = useStore((s) => s.selection)
  const set = useStore((s) => s.set)
  const { systems } = model
  const entities = isEntityUniverse(model)
  const rows = systems.reduce((a, s) => a + (s.dataset?.rowCount ?? 0), 0)
  return (
    <>
      {entities ? <EntityControls /> : rows > 0 && <p className="mb-1 hidden px-2 text-sm text-mute md:block">{formatNumber(rows)} rows</p>}
      <ul className="flex min-h-0 gap-1 overflow-x-auto md:grid md:grid-cols-[minmax(0,1fr)] md:content-start md:gap-0 md:overflow-x-hidden md:overflow-y-auto">
        {systems.map((s, i) => (
          <li key={s.id} className="shrink-0">
            <button
              type="button"
              onClick={() => onOpen(s.id)}
              aria-current={selection?.kind === 'system' && selection.system === i ? 'true' : undefined}
              onPointerEnter={() => set({ hover: { kind: 'system', system: i } })}
              onPointerLeave={() => set({ hover: null })}
              onFocus={() => set({ hover: { kind: 'system', system: i } })}
              onBlur={() => set({ hover: null })}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm hover:bg-raised aria-[current=true]:bg-raised md:min-h-9"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={s.dataset ? { background: s.color } : { border: `1.5px dashed ${s.color}` }}
                aria-hidden
              />
              <span className="max-w-44 truncate font-medium md:max-w-none md:min-w-0 md:flex-1">{s.name}</span>
              <span className="ml-auto hidden whitespace-nowrap text-mute md:inline">{entities && model.sizeless ? (s.entity!.span ? formatDay(s.entity!.span.to) : '') : s.total === null ? 'no source' : formatCompact(s.total)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
