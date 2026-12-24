import { formatDay, formatNumber } from '../../data/format'
import type { Snapshot } from '../../data/sources/adapter'
import { useStore } from '../../state/useStore'
import type { EntityUniverse } from '../../universe/model/entities'

/** The objects of a source without 3D, with the same numbers that shape the scene. */
export function EntityTable({ model, snapshot }: { model: EntityUniverse; snapshot: Snapshot }) {
  const selection = useStore((s) => s.selection)
  const set = useStore((s) => s.set)
  const { nouns, events } = snapshot.view
  const head = 'px-3 pb-2 text-right font-normal whitespace-nowrap'
  const cell = 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap'
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{nouns.entity[1]} of {snapshot.title}</caption>
        <thead className="text-mute first-letter:uppercase">
          <tr>
            <th className="pr-3 pb-2 text-left font-normal capitalize">{nouns.entity[0]}</th>
            <th className="px-3 pb-2 text-left font-normal capitalize">{nouns.category[0]}</th>
            <th className={`${head} capitalize`}>{nouns.size[1]}</th>
            <th className={`${head} capitalize`}>{nouns.reach[1]}</th>
            <th className={head}>Latest {nouns.event[1]}</th>
            <th className={`${head} capitalize`}>{nouns.start}</th>
            <th className={`${head} capitalize`}>{nouns.end}</th>
          </tr>
        </thead>
        <tbody>
          {model.systems.map((s, i) => {
            const e = s.entity!
            const active = selection?.kind === 'system' && selection.system === i
            return (
              <tr key={s.id} className={`border-t border-line ${active ? 'bg-raised' : ''}`}>
                <td className="py-1 pr-3">
                  <button type="button" aria-pressed={active} className="min-h-9 text-left font-medium underline decoration-line underline-offset-4 hover:decoration-ink" onClick={() => set({ selection: { kind: 'system', system: i } })}>{s.name}</button>
                </td>
                <td className="px-3 whitespace-nowrap"><span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: s.color }} aria-hidden />{model.hubs[e.hub]?.key}</td>
                <td className={cell}>{s.total === null ? 'No data' : formatNumber(s.total)}</td>
                <td className={cell}>{e.reachValue === null ? 'No data' : formatNumber(e.reachValue)}</td>
                <td className={cell}>{events ? formatNumber(e.events.length) : 'Unknown'}</td>
                <td className={cell}>{e.span ? formatDay(e.span.from) : 'Not stated'}</td>
                <td className={cell}>{e.span ? formatDay(e.span.to) : 'Not stated'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
