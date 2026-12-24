import type { Cell, Column } from './types'

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 0 })
const precise = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 })
const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const shortDay = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' })

export const formatNumber = (v: number): string => (Math.abs(v) < 10 && !Number.isInteger(v) ? precise : number).format(v)
export const formatCompact = (v: number): string => compact.format(v)
export const formatPercent = (v: number): string => percent.format(v)
export const formatDay = (ms: number): string => day.format(ms)
export const formatShortDay = (ms: number): string => shortDay.format(ms)
export const formatMonth = (ms: number): string => month.format(ms)
export const formatWeekday = (ms: number): string => weekday.format(ms)
/** `landing_page` reads as "Landing page". */
export const humanize = (name: string): string => name.replaceAll('_', ' ').replace(/ kb$/, ' (KB)').replace(/^./, (c) => c.toUpperCase())
export const toIsoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

export function formatCell(cell: Cell, column: Column): string {
  if (cell === null) return ''
  if (column.type === 'date' && typeof cell === 'number') {
    const iso = new Date(cell).toISOString()
    return column.dateOnly ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`
  }
  if (typeof cell === 'number') return precise.format(cell)
  return String(cell)
}

const clock = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false })
const localDay = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })
/** A moment in the reader's own time zone: the time today, and the date with the time on other days. */
export const formatMoment = (ms: number, now = Date.now()): string =>
  new Date(ms).toDateString() === new Date(now).toDateString() ? clock.format(ms) : `${localDay.format(ms)}, ${clock.format(ms)}`
