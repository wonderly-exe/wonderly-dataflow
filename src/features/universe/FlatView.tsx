import { formatDay, formatNumber, formatPercent, humanize } from '../../data/format'
import { isEntityUniverse, useSnapshot, useStore } from '../../state/useStore'
import { DemoTag } from '../../ui/DemoTag'
import { Sparkbars } from '../../ui/Sparkbars'
import type { Category, SystemModel } from '../../universe/model/system'
import { EmptySource } from './EmptySource'
import { EntityTable } from './EntityTable'
import { Inspector } from './Inspector'
import { SourceSwitcher } from './SourceSwitcher'

function TopList({ title, items }: { title: string | null; items: Category[] }) {
  const sum = items.reduce((a, i) => a + i.value, 0)
  if (!title || items.length === 0) return null
  return (
    <div className="min-w-0">
      <h3 className="text-sm text-mute">{humanize(title)}</h3>
      <ol className="mt-1 text-sm">
        {items.slice(0, 3).map((i) => (
          <li key={i.key} className="flex justify-between gap-3">
            <span className="truncate">{i.key}</span>
            <span className="text-soft tabular-nums">{i.missing ? 'no data' : sum ? formatPercent(i.value / sum) : ''}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function SystemRow({ system, onOpen }: { system: SystemModel; onOpen: () => void }) {
  const gaps = system.series.filter((p) => p.value === null).length
  const first = system.series[0]
  const last = system.series.at(-1)
  return (
    <li className="grid gap-x-8 gap-y-4 border-t border-line py-6 lg:grid-cols-[15rem_minmax(0,1fr)_24rem]">
      <div>
        <h2 className="text-xl font-semibold" style={{ fontStretch: '112%' }}>{system.name}</h2>
        <p className="text-sm text-mute">{system.description}</p>
        <p className="mt-2 text-lg">{system.total === null ? 'No data source' : `${formatNumber(system.total)} ${system.measureName}`}</p>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" className="btn" onClick={onOpen}>Open<span className="sr-only"> {system.name}</span></button>
          <DemoTag origin={system.origin} />
        </div>
      </div>
      {first && last ? (
        <div className="min-w-0 self-center">
          <Sparkbars
            series={system.series} peak={system.peak} color={system.color} unusual={system.unusual}
            label={`${system.measureName} from ${formatDay(first.t)} to ${formatDay(last.t)}. Best: ${formatNumber(system.peak)}.`}
          />
          <p className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm text-mute">
            <span>{formatDay(first.t)}</span>
            <span>
              Best day {formatNumber(system.peak)}
              {gaps > 0 && <span className="text-alert">, {gaps} without data</span>}
            </span>
            <span>{formatDay(last.t)}</span>
          </p>
        </div>
      ) : (
        <p className="self-center text-soft">{system.dataset ? 'This dataset has no date column.' : 'Unknown, not zero. Connect a source to see it.'}</p>
      )}
      <div className="grid grid-cols-2 gap-6 self-center">
        <TopList title={system.flowName} items={system.flows} />
        <TopList title={system.branchName} items={system.branches} />
      </div>
    </li>
  )
}

/** The same universe without 3D: for small screens, for assistive technology and for quick reading. */
export function FlatView({ onOpen }: { onOpen: (systemId: string) => void }) {
  const model = useStore((s) => s.universe)
  const snapshot = useSnapshot()
  const { systems } = model
  return (
    <div className="pointer-events-auto absolute inset-0 overflow-y-auto bg-space px-4 pt-22 pb-28 sm:px-6">
      <div className="mx-auto max-w-[82rem]">
        <div className="mb-6 md:w-80"><SourceSwitcher /></div>
        {snapshot && isEntityUniverse(model) && systems.length > 0 ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
            <EntityTable model={model} snapshot={snapshot} />
            <div className="order-first lg:order-none"><Inspector /></div>
          </div>
        ) : (
        <ul>
          {systems.map((s) => <SystemRow key={s.id} system={s} onOpen={() => onOpen(s.id)} />)}
        </ul>
        )}
        {systems.length === 0 && <div className="max-w-md"><EmptySource /></div>}
      </div>
    </div>
  )
}
