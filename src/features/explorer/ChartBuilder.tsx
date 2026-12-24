import { Suspense, lazy, useMemo, useState } from 'react'
import { formatCell, formatCompact, formatNumber } from '../../data/format'
import { grainFor, groupBy, timeSeries, timeExtent, type Aggregation, type Grain } from '../../data/query'
import { getColumn, type Dataset } from '../../data/types'
import { CHART, baseChart, categoryAxis, tooltip, valueAxis } from '../../ui/chartTheme'

const Chart = lazy(() => import('../../ui/Chart'))
const MAX_BARS = 20
const HOW: Record<Aggregation, string> = {
  sum: 'Sum', avg: 'Average', median: 'Median', min: 'Lowest', max: 'Highest', count: 'Number of rows', distinct: 'Different values',
}

const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function ChartBuilder({ dataset, rows }: { dataset: Dataset; rows: number[] }) {
  const { mapping, columns } = dataset
  const numbers = columns.filter((c) => c.type === 'number')
  const [by, setBy] = useState(mapping.time ?? mapping.branch ?? columns[0]!.key)
  const [measure, setMeasure] = useState(mapping.measure ?? '')
  const [how, setHow] = useState<Aggregation>(mapping.measure ? 'sum' : 'count')
  const [grain, setGrain] = useState<Grain | 'auto'>('auto')
  const byColumn = getColumn(dataset, by)!
  const isDate = byColumn.type === 'date'
  const counting = how === 'count' || measure === ''

  const { data, hidden } = useMemo(() => {
    const extent = isDate ? timeExtent(byColumn) : null
    const step = grain === 'auto' ? (extent ? grainFor(extent.from, extent.to) : 'day') : grain
    const groups = groupBy(dataset, rows, { by, measure: counting ? null : measure, how: counting ? 'count' : how, grain: step })
    if (!isDate) {
      const shown = groups.slice(0, MAX_BARS)
      return { data: shown.map((g) => ({ label: g.key === null ? '(missing)' : formatCell(g.key, byColumn), value: g.value })), hidden: groups.length - shown.length }
    }
    // The empty buckets come from the calendar, so a gap in the records is a gap in the line.
    const values = new Map(groups.map((g) => [g.key, g.value]))
    const calendar = timeSeries(dataset, rows, by, null, step)
    return { data: calendar.map((p) => ({ label: formatCell(p.t, { ...byColumn, dateOnly: true }), value: values.get(p.t) ?? null })), hidden: 0 }
  }, [dataset, rows, by, byColumn, isDate, measure, how, counting, grain])

  const title = `${counting ? 'Number of rows' : `${HOW[how]} of ${getColumn(dataset, measure)?.name}`} by ${byColumn.name}`
  const option = useMemo(() => {
    const labels = data.map((d) => d.label)
    const values = data.map((d) => d.value)
    const numberAxis = { ...valueAxis, axisLabel: { ...valueAxis.axisLabel, formatter: (v: number) => (Math.abs(v) >= 10_000 ? formatCompact(v) : formatNumber(v)) } }
    const tip = {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: isDate ? 'line' : 'shadow', lineStyle: { color: CHART.mute }, shadowStyle: { color: 'rgba(133,147,184,0.12)' } },
      formatter: (items: { dataIndex: number }[]) => {
        const d = data[items[0]?.dataIndex ?? 0]
        return d ? `${escapeHtml(d.label)}<br/><b>${d.value === null ? 'no data' : formatNumber(d.value)}</b>` : ''
      },
    }
    if (isDate) {
      return {
        ...baseChart, tooltip: tip, xAxis: { ...categoryAxis, boundaryGap: false, data: labels }, yAxis: numberAxis,
        series: [{ type: 'line', data: values, symbolSize: 8, showSymbol: data.length < 3, connectNulls: false, lineStyle: { width: 2, color: CHART.series }, itemStyle: { color: CHART.series }, areaStyle: { color: CHART.series, opacity: 0.1 } }],
      }
    }
    return {
      ...baseChart, tooltip: tip, xAxis: numberAxis,
      yAxis: { ...categoryAxis, inverse: true, data: labels, axisLabel: { ...categoryAxis.axisLabel, width: 150, overflow: 'truncate' } },
      series: [{ type: 'bar', data: values, barMaxWidth: 22, itemStyle: { color: CHART.series, borderRadius: [0, 4, 4, 0] } }],
    }
  }, [data, isDate])

  return (
    <div className="flex h-full min-h-0 flex-col rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm text-mute">Group by
          <select id="chart-by" className="field" value={by} onChange={(e) => setBy(e.target.value)}>
            {columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        </label>
        {isDate && (
          <label className="grid gap-1 text-sm text-mute">Step
            <select id="chart-grain" className="field" value={grain} onChange={(e) => setGrain(e.target.value as Grain | 'auto')}>
              <option value="auto">Automatic</option><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option>
            </select>
          </label>
        )}
        <label className="grid gap-1 text-sm text-mute">Show
          <select id="chart-how" className="field" value={counting ? 'count' : how} onChange={(e) => {
            const next = e.target.value as Aggregation
            setHow(next)
            if (next !== 'count' && !measure) setMeasure(numbers[0]?.key ?? columns[0]!.key)
          }}>
            {(Object.keys(HOW) as Aggregation[]).filter((h) => numbers.length > 0 || h === 'count' || h === 'distinct').map((h) => <option key={h} value={h}>{HOW[h]}</option>)}
          </select>
        </label>
        {!counting && (
          <label className="grid gap-1 text-sm text-mute">Of
            <select id="chart-measure" className="field" value={measure} onChange={(e) => setMeasure(e.target.value)}>
              {(how === 'distinct' ? columns : numbers).map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </label>
        )}
      </div>
      <h3 className="mt-5 mb-2 font-semibold">{title}</h3>
      {rows.length === 0 ? <p className="text-soft">No row matches these filters.</p> : (
        <Suspense fallback={<div className="min-h-72 flex-1" />}>
          <Chart option={option} className="min-h-72 flex-1" label={`${title}. ${data.length} groups.`} />
        </Suspense>
      )}
      {hidden > 0 && <p className="mt-2 text-sm text-mute">The {MAX_BARS} largest groups are shown. {hidden.toLocaleString('en')} more are not.</p>}
    </div>
  )
}
