import { ArrowLeft } from 'lucide-react'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { formatDay, formatNumber, formatPercent, humanize } from '../../data/format'
import { findInsights } from '../../data/insights'
import type { Dataset } from '../../data/types'
import { useStore, type DayRange } from '../../state/useStore'
import { DemoTag } from '../../ui/DemoTag'
import { DropZone } from '../../ui/DropZone'
import { RankedBars } from '../../ui/RankedBars'
import type { SystemModel } from '../../universe/model/system'
import { InsightList } from './InsightList'
import { RangePicker } from './RangePicker'
import { TrendChart } from './TrendChart'
import { useAnalysis, type Selections } from './useAnalysis'

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="border-t border-line py-6">
    <h2 className="mb-3 text-lg font-semibold">{title}</h2>
    {children}
  </section>
)

/** Metrics people look for in web analytics, and why this dataset cannot give them. */
function unavailableMetrics(dataset: Dataset): [string, string][] {
  const names = dataset.columns.map((c) => c.name.toLowerCase()).join(' ')
  if (!/visit|session|page.?view/.test(names)) return []
  const list: [string, string][] = []
  if (!/unique|user/.test(names)) list.push(['Unique visitors', 'The records hold visits per day. Adding days together would count the same person again.'])
  if (!/country|city|region/.test(names)) list.push(['Geography', 'The dataset has no country or city column.'])
  if (!/duration|bounce|engage/.test(names)) list.push(['Engagement', 'The dataset has no duration or bounce column.'])
  return list
}

function Unconnected({ system }: { system: SystemModel }) {
  const [, navigate] = useLocation()
  return (
    <div className="max-w-md py-4">
      <p className="text-lg">This project has no data source, so its traffic is unknown.</p>
      <p className="mt-2 text-soft">That is not the same as zero, which is why {system.name} appears as a hollow, broken ring. Import a file to add a project with real records.</p>
      <div className="mt-5"><DropZone compact onDone={(id) => navigate(`/explorer/${id}`)} /></div>
    </div>
  )
}

function Analytics({ system, dataset }: { system: SystemModel; dataset: Dataset }) {
  const range = useStore((s) => s.range)
  const set = useStore((s) => s.set)
  const [selections, setSelections] = useState<Selections>({})
  const a = useAnalysis(dataset, range, selections)
  const insights = useMemo(() => findInsights(dataset), [dataset])
  const unavailable = useMemo(() => unavailableMetrics(dataset), [dataset])
  const unit = system.measureName
  const change = a.previous?.total && a.total !== null ? a.total / a.previous.total - 1 : null
  const recorded = a.series.length - a.missingDays
  const chosen = Object.entries(selections)

  const toggle = (column: string, key: string | null): void =>
    setSelections((now) => {
      const { [column]: _, ...rest } = now
      return key === null ? rest : { ...rest, [column]: key }
    })
  const setRange = (next: DayRange | null): void => set({ range: next })

  return (
    <>
      {a.extent && a.range && <RangePicker extent={a.extent} value={a.range} onChange={setRange} />}
      {chosen.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Active filters">
          {chosen.map(([column, value]) => (
            <li key={column}>
              <button type="button" className="btn min-h-8 px-3" onClick={() => toggle(column, null)} aria-label={`Remove the filter ${value}`}>
                {value} <span aria-hidden className="text-mute">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 mb-5 flex flex-wrap items-end gap-x-8 gap-y-3">
        <p>
          <span className="block text-[clamp(2.6rem,5vw,3.75rem)] leading-none font-semibold tracking-tight">{a.total === null ? 'No data' : formatNumber(a.total)}</span>
          <span className="mt-1.5 block text-soft">{unit}{a.range && `, ${formatDay(a.range.from)} to ${formatDay(a.range.to)}`}</span>
        </p>
        <div className="text-sm text-soft">
          {change !== null && a.previous ? (
            <p>
              <strong className="text-base font-semibold text-ink">{change >= 0 ? '▲' : '▼'} {formatPercent(Math.abs(change))}</strong> against the {a.previousSeries.length} days before
              {a.previous.missing !== a.missingDays && <span className="block text-amber">The two periods do not cover the same number of recorded days.</span>}
            </p>
          ) : (
            a.range && <p>There is no earlier period of this length to compare with.</p>
          )}
          {recorded > 0 && a.total !== null && <p>{formatNumber(a.total / recorded)} a day on average{a.missingDays > 0 && `, over ${recorded} recorded days (${a.missingDays} missing)`}</p>}
        </div>
      </div>
      {a.series.length > 0 ? <TrendChart series={a.series} previous={a.previousSeries} unit={unit} /> : <p className="text-soft">This dataset has no date column, so there is no trend.</p>}

      {a.dimensions.length > 0 && (
        <div className="mt-6 grid gap-x-8 border-t border-line pt-6 md:grid-cols-2">
          {a.dimensions.map(({ column, groups, sum }) => (
            <section key={column.key} className="mb-7 min-w-0">
              <h2 className="mb-2 px-2 text-lg font-semibold">{humanize(column.name)}</h2>
              <RankedBars
                items={groups.slice(0, 8).map((g) => ({ key: String(g.key ?? '(missing)'), value: g.value }))}
                total={sum}
                selected={selections[column.key] ?? null}
                onSelect={(key) => toggle(column.key, key === '(missing)' ? null : key)}
              />
              {groups.length > 8 && <p className="px-2 pt-1 text-sm text-mute">{groups.length - 8} more in the Explorer</p>}
            </section>
          ))}
        </div>
      )}

      <Section title="Insights"><InsightList insights={insights} /></Section>

      {a.others.length > 0 && (
        <Section title="Other measures">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-mute"><th className="pb-1 font-normal">Column</th><th className="pb-1 text-right font-normal">Total</th><th className="pb-1 text-right font-normal">Per row</th><th className="pb-1 text-right font-normal">Rows without it</th></tr></thead>
            <tbody>
              {a.others.map((o) => (
                <tr key={o.column.key} className="border-t border-line">
                  <td className="py-2">{humanize(o.column.name)}</td>
                  <td className="py-2 text-right tabular-nums">{o.total === null ? 'No data' : formatNumber(o.total)}</td>
                  <td className="py-2 text-right tabular-nums">{o.total === null ? '' : formatNumber(o.total / Math.max(1, a.rows - o.missing))}</td>
                  <td className="py-2 text-right tabular-nums">{formatNumber(o.missing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
      {unavailable.length > 0 && (
        <Section title="Not available from this source">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            {unavailable.map(([name, why]) => <div key={name} className="contents"><dt className="font-medium">{name}</dt><dd className="text-soft">{why}</dd></div>)}
          </dl>
        </Section>
      )}
      <p className="border-t border-line py-5 text-sm text-mute">
        Source: {dataset.source.label}, {formatNumber(a.rows)} of {formatNumber(dataset.rowCount)} rows in view.{' '}
        <Link href={`/explorer/${dataset.id}`} className="text-ink underline decoration-mute underline-offset-4 hover:decoration-ink">See the rows</Link>
      </p>
    </>
  )
}

export function Workspace({ system }: { system: SystemModel | undefined }) {
  const flat = useStore((s) => s.flat)
  return (
    <motion.section
      aria-label="Project workspace"
      initial={{ opacity: 0, x: 48 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.45, delay: flat ? 0 : 0.25, ease: [0.2, 0.7, 0.2, 1] }}
      className={`pointer-events-auto absolute top-16 right-0 bottom-0 z-10 w-full overflow-y-auto border-t border-line bg-surface px-4 pt-4 pb-6 sm:px-8 ${flat ? '' : 'min-[900px]:w-[60vw] min-[900px]:max-w-[60rem] min-[900px]:rounded-tl-2xl min-[900px]:border-l'}`}
    >
      <Link href="/universe" className="-ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm text-soft hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Universe
      </Link>
      {system ? (
        <>
          <header className="mt-1 mb-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="display text-[clamp(1.9rem,3.4vw,2.75rem)]">{system.name}</h1>
              <DemoTag origin={system.origin} />
            </div>
            <p className="mt-1 text-soft">{system.description}</p>
          </header>
          {system.dataset ? <Analytics system={system} dataset={system.dataset} /> : <Unconnected system={system} />}
        </>
      ) : (
        <p className="mt-6 text-lg">This project does not exist here. It may have been removed, or it was imported in another browser.</p>
      )}
    </motion.section>
  )
}
