import { formatDay, formatNumber, formatPercent } from './format'
import { DAY, groupBy, median, selectRows, timeExtent, timeSeries, total, type SeriesPoint } from './query'
import { getColumn, type Dataset } from './types'

export interface Insight {
  id: string
  kind: 'trend' | 'unusual' | 'concentration' | 'shift' | 'gap'
  title: string
  detail: string
  /** How it was computed, in plain words. Every insight must be checkable. */
  method: string
  days?: number[]
}

export interface Anomaly {
  t: number
  value: number
  expected: number
}

/** Compares each day with the same weekday in the surrounding weeks. Robust to trends and to weekly rhythm. */
export function findAnomalies(series: SeriesPoint[]): Anomaly[] {
  const days: { t: number; value: number; expected: number; spread: number; difference: number }[] = []
  series.forEach((point, i) => {
    if (point.value === null) return
    const peers: number[] = []
    for (let w = -4; w <= 4; w++) {
      const peer = w === 0 ? undefined : series[i + w * 7]?.value
      if (typeof peer === 'number') peers.push(peer)
    }
    if (peers.length < 4) return
    const expected = median(peers)
    const spread = Math.max(median(peers.map((p) => Math.abs(p - expected))) * 1.4826, expected * 0.05, 1)
    days.push({ t: point.t, value: point.value, expected, spread, difference: Math.abs(point.value - expected) })
  })
  if (days.length === 0) return []
  // Eight peers can agree by chance. In a series that is noisy everywhere, a jump has to beat that noise too.
  const noise = median(days.map((d) => d.difference)) * 1.4826
  return days
    .filter((d) => d.difference > 4 * d.spread && d.difference > 5 * noise && d.difference > d.expected * 0.5)
    .map(({ t, value, expected }) => ({ t, value, expected }))
}

/** Whole weeks, so both periods hold the same number of weekends. */
const WINDOW = 28

export function findInsights(dataset: Dataset): Insight[] {
  const { time, measure, branch, flow } = dataset.mapping
  const all = selectRows(dataset)
  const unit = (getColumn(dataset, measure)?.name ?? 'rows').toLowerCase()
  const insights: Insight[] = []
  const grand = total(dataset, all, measure)

  const timeColumn = getColumn(dataset, time)
  const extent = timeColumn && timeExtent(timeColumn)
  if (time && extent) {
    const series = timeSeries(dataset, all, time, measure, 'day')
    const recent = series.slice(-WINDOW)
    const before = series.slice(-2 * WINDOW, -WINDOW)
    const covered = (s: SeriesPoint[]): number => s.filter((p) => p.value !== null).length
    // Comparing periods with unequal coverage would present a tracking gap as a trend.
    if (before.length === WINDOW && covered(recent) >= WINDOW - 3 && covered(before) >= WINDOW - 3) {
      const mean = (s: SeriesPoint[]): number => s.reduce((a, p) => a + (p.value ?? 0), 0) / covered(s)
      const [now, then] = [mean(recent), mean(before)]
      const change = then > 0 ? now / then - 1 : 0
      if (Math.abs(change) >= 0.05) {
        insights.push({
          id: 'trend',
          kind: 'trend',
          title: `Daily ${unit} ${change > 0 ? 'rose' : 'fell'} ${formatPercent(Math.abs(change))} in the last ${WINDOW} days`,
          detail: `${formatNumber(now)} a day on average, from ${formatNumber(then)} in the ${WINDOW} days before.`,
          method: `Mean of recorded days in the last ${WINDOW} days, against the ${WINDOW} days before them.`,
        })
      }
    }

    const anomalies = findAnomalies(series)
    const strongest = [...anomalies].sort((a, b) => Math.abs(b.value - b.expected) - Math.abs(a.value - a.expected))[0]
    if (strongest) {
      insights.push({
        id: 'unusual',
        kind: 'unusual',
        title: `${formatDay(strongest.t)} was unusual: ${formatNumber(strongest.value)} ${unit}`,
        detail: `That weekday usually brings about ${formatNumber(strongest.expected)}.${anomalies.length > 1 ? ` ${anomalies.length} unusual days in total.` : ''}`,
        method: 'Each day against the median of the same weekday in the four weeks before and after. Flagged when it differs by more than half, by four robust deviations of those weeks and by five of the whole series.',
        days: anomalies.map((a) => a.t),
      })
    }

    const gaps = series.filter((p) => p.value === null)
    if (gaps.length > 0) {
      insights.push({
        id: 'gap',
        kind: 'gap',
        title: `${gaps.length} ${gaps.length === 1 ? 'day has' : 'days have'} no data`,
        detail: `First on ${formatDay(gaps[0]!.t)}. These days are unknown, so they are left out of averages.`,
        method: 'Calendar days inside the dataset range with no row, or with no value in any row.',
        days: gaps.map((g) => g.t),
      })
    }

    if (flow && series.length >= 2 * WINDOW) {
      const share = (from: number, to: number): Map<unknown, number> => {
        const rows = selectRows(dataset, { filters: [{ column: time, op: 'gte', value: from }, { column: time, op: 'lte', value: to + DAY - 1 }] })
        const sum = total(dataset, rows, measure) ?? 0
        return new Map(
          groupBy(dataset, rows, { by: flow, measure, how: measure ? 'sum' : 'count' }).map((g) => [g.key, sum ? (g.value ?? 0) / sum : 0]),
        )
      }
      const now = share(extent.to - (WINDOW - 1) * DAY, extent.to)
      const then = share(extent.from, extent.from + (WINDOW - 1) * DAY)
      const moved = [...now].map(([key, s]) => ({ key, s, was: then.get(key) ?? 0 })).sort((a, b) => Math.abs(b.s - b.was) - Math.abs(a.s - a.was))[0]
      if (moved && Math.abs(moved.s - moved.was) >= 0.05) {
        insights.push({
          id: 'shift',
          kind: 'shift',
          title: `${String(moved.key ?? 'Missing')} went from ${formatPercent(moved.was)} to ${formatPercent(moved.s)} of ${unit}`,
          detail: `The largest change of share in "${getColumn(dataset, flow)?.name}".`,
          method: `Share in the last ${WINDOW} days against the first ${WINDOW} days of the dataset.`,
        })
      }
    }
  }

  if (branch && grand) {
    const top = groupBy(dataset, all, { by: branch, measure, how: measure ? 'sum' : 'count' })[0]
    const share = top?.value ? top.value / grand : 0
    if (top && share >= 0.3) {
      insights.push({
        id: 'concentration',
        kind: 'concentration',
        title: `${String(top.key ?? 'Missing')} brings ${formatPercent(share)} of all ${unit}`,
        detail: `${formatNumber(top.value ?? 0)} of ${formatNumber(grand)}.`,
        method: `Share of the largest value in "${getColumn(dataset, branch)?.name}" over the whole dataset.`,
      })
    }
  }
  return insights
}
