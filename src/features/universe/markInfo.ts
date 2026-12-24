import { formatDay, formatNumber, formatPercent, formatWeekday, humanize } from '../../data/format'
import { groupBy, nextBucket, selectRows } from '../../data/query'
import type { Mark } from '../../state/useStore'
import { totalText, type SystemModel, type UniverseModel } from '../../universe/model/system'

export interface MarkInfo {
  title: string
  subtitle: string
  /** `null` is stated as "no data", never as zero. */
  value: string | null
  note?: string
  system?: SystemModel
}

const GRAIN_LABEL = { day: '', week: 'Week of ', month: 'Month of ' }

export function describeMark(model: UniverseModel, mark: Mark): MarkInfo | null {
  if (mark.kind === 'hub') {
    const hub = model.hubs[mark.index]
    if (!hub) return null
    const fed = model.systems.filter((s) => s.flows.some((f) => f.key === hub.key))
    if (model.kind === 'entities') return { title: hub.key, subtitle: humanize(model.hubNoun), value: hub.detail ?? null }
    return { title: hub.key, subtitle: model.hubNoun, value: `Feeds ${fed.length} ${fed.length === 1 ? 'project' : 'projects'}` }
  }
  const system = model.systems[mark.system]
  if (!system) return null
  const { entity } = system
  const unit = system.measureName
  if (entity && mark.kind === 'system') {
    return {
      title: system.name, subtitle: model.hubs[entity.hub]?.key ?? '', system,
      value: system.total === null ? null : totalText(system), note: 'Select to see its data.',
    }
  }
  if (mark.kind === 'system') {
    return {
      title: system.name, subtitle: system.description, system,
      value: system.total === null ? null : `${formatNumber(system.total)} ${unit}`,
      note: system.dataset ? `${formatNumber(system.dataset.rowCount)} rows. Select to open.` : 'No data source connected.',
    }
  }
  if (mark.kind === 'branch') {
    const branch = system.branches[mark.index]
    if (!branch) return null
    const sum = system.branches.reduce((a, b) => a + b.value, 0)
    return {
      title: branch.key, subtitle: `${humanize(system.branchName ?? 'Category')} in ${system.name}`, system,
      value: branch.missing ? null : `${formatNumber(branch.value)} ${unit}`, ...(sum && !branch.missing ? { note: `${formatPercent(branch.value / sum)} of the project` } : {}),
    }
  }
  const point = system.series[mark.index]
  if (!point) return null
  if (entity) {
    return { title: `${GRAIN_LABEL[system.grain]}${formatDay(point.t)}`, subtitle: system.name, value: `${formatNumber(point.value ?? 0)} ${entity.eventNoun[point.value === 1 ? 0 : 1]}`, system }
  }
  return {
    title: `${GRAIN_LABEL[system.grain]}${formatDay(point.t)}`,
    subtitle: system.grain === 'day' ? `${formatWeekday(point.t)} in ${system.name}` : system.name,
    value: point.value === null ? null : `${formatNumber(point.value)} ${unit}`, system,
    ...(system.unusual.has(point.t) ? { note: 'Unusual for this weekday' } : {}),
  }
}

export interface Breakdown {
  title: string
  items: { key: string; value: number | null }[]
  /** Shares cannot be added to other measures, so they are printed as percentages. */
  asShare?: boolean
}

/** What a selected mark is made of. */
export function breakDown(model: UniverseModel, mark: Mark): Breakdown | null {
  if (mark.kind === 'hub') {
    const key = model.hubs[mark.index]?.key
    if (model.kind === 'entities') {
      const members = model.systems.filter((s) => s.entity?.hub === mark.index)
      const byTotal = members.toSorted((a, b) => (b.total ?? -1) - (a.total ?? -1)).slice(0, 8)
      return { title: `By ${members[0]?.measureName ?? 'size'}`, items: byTotal.map((s) => ({ key: s.name, value: s.total })) }
    }
    const items = model.systems.flatMap((s) => {
      const sum = s.flows.reduce((a, f) => a + f.value, 0)
      const flow = s.flows.find((f) => f.key === key)
      return flow && sum ? [{ key: s.name, value: flow.value / sum }] : []
    })
    return { title: 'Share of each project', items: items.sort((a, b) => b.value - a.value), asShare: true }
  }
  if (mark.kind === 'system') return null
  const system = model.systems[mark.system]
  if (!system?.dataset) return null
  const { dataset, grain } = system
  const { time, measure, branch, flow } = dataset.mapping
  const by = flow ?? branch
  if (!by) return null
  const filters =
    mark.kind === 'day' && time && system.series[mark.index]
      ? [
          { column: time, op: 'gte' as const, value: system.series[mark.index]!.t },
          { column: time, op: 'lte' as const, value: nextBucket(system.series[mark.index]!.t, grain) - 1 },
        ]
      : mark.kind === 'branch' && branch && branch !== by
        ? [{ column: branch, op: 'eq' as const, value: system.branches[mark.index]?.key ?? null }]
        : null
  if (!filters) return null
  const groups = groupBy(dataset, selectRows(dataset, { filters }), { by, measure, how: measure ? 'sum' : 'count' })
  return { title: `By ${humanize(dataset.columns.find((c) => c.key === by)?.name ?? '').toLowerCase()}`, items: groups.slice(0, 6).map((g) => ({ key: String(g.key ?? '(missing)'), value: g.value })) }
}

