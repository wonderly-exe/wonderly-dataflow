import { Suspense, lazy, useMemo } from 'react'
import { findAnomalies } from '../../data/insights'
import { formatCompact, formatDay, formatNumber, formatShortDay } from '../../data/format'
import type { SeriesPoint } from '../../data/query'
import { CHART, baseChart, categoryAxis, tooltip, valueAxis } from '../../ui/chartTheme'

const Chart = lazy(() => import('../../ui/Chart'))

interface TrendChartProps {
  series: SeriesPoint[]
  previous: SeriesPoint[]
  unit: string
}

export function TrendChart({ series, previous, unit }: TrendChartProps) {
  const option = useMemo(() => {
    const unusual = findAnomalies(series)
    const line = { type: 'line', symbol: 'circle', symbolSize: 8, showSymbol: series.length === 1, connectNulls: false }
    return {
      ...baseChart,
      grid: { ...baseChart.grid, top: previous.length ? 36 : 16 },
      legend: previous.length
        ? { top: 0, left: 0, itemWidth: 16, itemHeight: 2, icon: 'rect', textStyle: { color: CHART.soft, fontSize: 13 }, data: ['This period', 'Previous period'] }
        : undefined,
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        axisPointer: { type: 'line', lineStyle: { color: CHART.mute } },
        formatter: (items: { dataIndex: number }[]) => {
          const i = items[0]?.dataIndex ?? 0
          const point = series[i]
          if (!point) return ''
          const text = (p: SeriesPoint): string => `${formatDay(p.t)}: <b>${p.value === null ? 'no data' : `${formatNumber(p.value)}`}</b>`
          const before = previous[i]
          return `${text(point)}${before ? `<br/><span style="color:${CHART.mute}">${text(before)}</span>` : ''}`
        },
      },
      xAxis: { ...categoryAxis, boundaryGap: false, data: series.map((p) => formatShortDay(p.t)) },
      yAxis: { ...valueAxis, axisLabel: { ...valueAxis.axisLabel, formatter: (v: number) => (v >= 10_000 ? formatCompact(v) : formatNumber(v)) } },
      series: [
        ...(previous.length
          ? [{ ...line, name: 'Previous period', data: previous.map((p) => p.value), lineStyle: { width: 1.5, color: CHART.previous }, itemStyle: { color: CHART.previous }, z: 1 }]
          : []),
        {
          ...line,
          name: 'This period',
          data: series.map((p) => p.value),
          lineStyle: { width: 2, color: CHART.series },
          itemStyle: { color: CHART.series },
          areaStyle: { color: CHART.series, opacity: 0.1 },
          z: 2,
          markPoint: {
            symbol: 'circle', symbolSize: 10, label: { show: false }, silent: true,
            itemStyle: { color: CHART.amber, borderColor: '#0a1122', borderWidth: 2 },
            data: unusual.map((a) => ({ coord: [series.findIndex((p) => p.t === a.t), a.value] })),
          },
        },
      ],
    }
  }, [series, previous])
  return (
    <Suspense fallback={<div className="h-64" />}>
      <Chart option={option} className="h-64" label={`${unit} per day. The same values are listed in the Explorer table.`} />
    </Suspense>
  )
}
