import { ArrowUpRight, LoaderCircle, X } from 'lucide-react'
import { useEffect } from 'react'
import { formatCell, formatDay, formatNumber, formatPercent, humanize } from '../../data/format'
import type { EntityDetail, Snapshot } from '../../data/sources/adapter'
import { getColumn } from '../../data/types'
import { loadDetail } from '../../state/connect'
import { detailKey, useStore } from '../../state/useStore'
import { DemoTag } from '../../ui/DemoTag'
import { Sparkbars } from '../../ui/Sparkbars'
import type { SystemModel } from '../../universe/model/system'

function Detail({ detail, color }: { detail: EntityDetail; color: string }) {
  const { shares, series } = detail
  const sum = shares?.items.reduce((a, i) => a + i.value, 0) ?? 0
  const peak = Math.max(0, ...(series?.points.map((p) => p.value ?? 0) ?? []))
  const total = series?.points.reduce((a, p) => a + (p.value ?? 0), 0) ?? 0
  return (
    <>
      {shares && (
        <section className="mt-4">
          <h3 className="mb-1.5 text-sm text-mute">{shares.title}</h3>
          {sum === 0 ? <p className="text-sm text-soft">None detected.</p> : (
            <ul className="grid gap-1.5 text-sm">
              {shares.items.slice(0, 5).map((i) => (
                <li key={i.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
                  <span className="truncate">{i.key}</span>
                  <span className="tabular-nums">{formatPercent(i.value / sum)}</span>
                  <span className="col-span-2 mt-0.5 block h-1 rounded-r bg-[#38a3dc]" style={{ width: `${(i.value / shares.items[0]!.value) * 100}%` }} />
                </li>
              ))}
            </ul>
          )}
          {shares.items.length > 5 && <p className="mt-1 text-sm text-mute">{shares.items.length - 5} more</p>}
        </section>
      )}
      {series && series.points.length > 0 && (
        <section className="mt-4">
          <h3 className="text-sm text-mute">{series.title}</h3>
          <p className="mb-1 font-semibold">{formatNumber(total)}</p>
          <Sparkbars series={series.points} peak={peak} color={color} unusual={new Set()} label={`${series.title}: ${formatNumber(total)} in total, at most ${formatNumber(peak)} in a week.`} />
        </section>
      )}
      {detail.notices.map((n) => <p key={n} className="mt-3 text-sm text-soft">{n}</p>)}
    </>
  )
}

/** Everything known about the selected object, as the source states it. */
export function EntityPanel({ snapshot, system }: { snapshot: Snapshot; system: SystemModel }) {
  const { view } = snapshot
  const entity = system.entity!
  const state = useStore((s) => s.details[detailKey(snapshot.id, system.id)])
  const set = useStore((s) => s.set)
  useEffect(() => void loadDetail(snapshot.id, system.id), [snapshot.id, system.id])

  const table = snapshot.datasets.find((d) => d.id === view.entities)!
  const url = getColumn(table, view.url)?.values[entity.row]
  const facts = view.facts.flatMap((key) => {
    const column = getColumn(table, key)
    const cell = column?.values[entity.row] ?? null
    if (!column) return []
    // Dates of activity read best as days.
    const text = cell === null ? null : column.type === 'date' ? formatDay(cell as number) : typeof cell === 'boolean' ? (cell ? 'Yes' : 'No') : formatCell(cell, column)
    return [[humanize(column.name), text] as const]
  })
  const [, events] = view.nouns.event
  return (
    <section aria-label="Selection" className="panel pointer-events-auto max-h-[46vh] w-full overflow-y-auto p-4 sm:w-80 md:max-h-[calc(100vh-11.5rem)]">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-lg leading-snug font-semibold break-words">{system.name}</h2>
        <button type="button" aria-label="Clear the selection" className="-m-1.5 grid size-10 shrink-0 place-items-center rounded-lg text-mute hover:bg-raised hover:text-ink" onClick={() => set({ selection: null })}>
          <X className="size-4" />
        </button>
      </div>
      {system.description && <p className="mt-1 text-sm break-words text-soft" dir="auto">{system.description}</p>}
      <p className="mt-3 text-2xl font-semibold">
        {system.total === null ? 'No data' : formatNumber(system.total)} <span className="text-base font-normal text-soft">{system.total === 1 ? view.nouns.size[0] : view.nouns.size[1]}</span>
      </p>
      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        {facts.map(([name, text]) => (
          <div key={name} className="contents"><dt className="text-mute">{name}</dt><dd className={`text-right break-words ${text === null ? 'text-mute' : ''}`}>{text ?? 'Not stated'}</dd></div>
        ))}
        <dt className="text-mute">Latest {events} read</dt>
        <dd className="text-right">{view.events ? formatNumber(entity.events.length) : 'Unknown'}</dd>
      </dl>

      {state?.status === 'ready' && <Detail detail={state.detail} color={system.color} />}
      {(!state || state.status === 'loading') && <p role="status" className="mt-4 flex items-center gap-2 text-sm text-mute"><LoaderCircle className="size-4 animate-spin" aria-hidden /> Reading more from {snapshot.service}…</p>}
      {state?.status === 'failed' && (
        <div role="alert" className="mt-4 text-sm">
          <p className="text-alert">{state.message}</p>
          <button type="button" className="btn mt-2" onClick={() => void loadDetail(snapshot.id, system.id, true)}>Try again</button>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between gap-3">
        {typeof url === 'string' && /^https:\/\//.test(url) && (
          <a href={url} target="_blank" rel="noreferrer" className="btn">Open on {snapshot.service} <ArrowUpRight className="size-4" aria-hidden /></a>
        )}
        <DemoTag origin={system.origin} />
      </div>
    </section>
  )
}
