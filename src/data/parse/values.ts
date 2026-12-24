const NULL_TOKENS = new Set(['', 'null', 'n/a', 'nan', 'undefined', '-', '—', '(not set)'])

export const isNullToken = (raw: string): boolean => NULL_TOKENS.has(raw.trim().toLowerCase())

/** Arabic-Indic and Persian digits become ASCII digits, so exports in those locales parse as numbers. */
const asciiDigits = (raw: string): string =>
  raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))

const PLAIN_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i
const GROUPED_NUMBER = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/

export function parseNumber(input: string): number | null {
  const raw = asciiDigits(input.trim())
  // A leading zero marks an identifier (phone, postcode), which must not lose its zeros.
  if (/^0\d/.test(raw)) return null
  if (PLAIN_NUMBER.test(raw)) return Number(raw)
  if (GROUPED_NUMBER.test(raw)) return Number(raw.replaceAll(',', ''))
  return null
}

export function parseBoolean(input: string): boolean | null {
  const raw = input.trim().toLowerCase()
  if (raw === 'true' || raw === 'yes') return true
  if (raw === 'false' || raw === 'no') return false
  return null
}

export type DateOrder = 'dmy' | 'mdy'
export interface ParsedDate {
  ms: number
  hasTime: boolean
  hasZone: boolean
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const ISO =
  /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i
const COMPACT = /^((?:19|20)\d{2})(\d{2})(\d{2})$/
const SLASHED = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
const NAMED_MONTH_FIRST = /^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i
const NAMED_DAY_FIRST = /^(\d{1,2}) ([a-z]{3,9})\.? (\d{4})$/i

function utc(y: number, m: number, d: number, h = 0, min = 0, s = 0): number | null {
  if (h > 23 || min > 59 || s > 59) return null
  const date = new Date(Date.UTC(y, m - 1, d, h, min, s))
  // Date.UTC rolls 30 February over to March. That is an invalid date, not a March one.
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.getTime() : null
}

const monthIndex = (name: string): number => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1

export function parseDate(input: string, order: DateOrder, allowCompact: boolean): ParsedDate | null {
  const raw = asciiDigits(input.trim())
  let ms: number | null = null
  let hasTime = false
  let hasZone = false

  let m = ISO.exec(raw)
  if (m) {
    hasTime = m[4] !== undefined
    ms = utc(+m[1]!, +m[2]!, +m[3]!, +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
    const zone = m[7]
    if (ms !== null && zone) {
      hasZone = true
      if (zone.toUpperCase() !== 'Z') {
        const sign = zone.startsWith('-') ? -1 : 1
        ms -= sign * (+zone.slice(1, 3) * 60 + +zone.slice(-2)) * 60_000
      }
    }
  } else if (allowCompact && (m = COMPACT.exec(raw))) {
    ms = utc(+m[1]!, +m[2]!, +m[3]!)
  } else if ((m = SLASHED.exec(raw))) {
    hasTime = m[4] !== undefined
    const [day, month] = order === 'dmy' ? [+m[1]!, +m[2]!] : [+m[2]!, +m[1]!]
    ms = utc(+m[3]!, month, day, +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
  } else if ((m = NAMED_MONTH_FIRST.exec(raw))) {
    const month = monthIndex(m[1]!)
    ms = month ? utc(+m[3]!, month, +m[2]!) : null
  } else if ((m = NAMED_DAY_FIRST.exec(raw))) {
    const month = monthIndex(m[2]!)
    ms = month ? utc(+m[3]!, month, +m[1]!) : null
  }
  return ms === null ? null : { ms, hasTime, hasZone }
}

/** Decides day-first or month-first from the values themselves. `null` means they do not settle it. */
export function detectDateOrder(values: Iterable<string>): { order: DateOrder; certain: boolean; relevant: boolean } {
  let relevant = false
  for (const value of values) {
    const m = SLASHED.exec(asciiDigits(value.trim()))
    if (!m) continue
    relevant = true
    if (+m[1]! > 12) return { order: 'dmy', certain: true, relevant }
    if (+m[2]! > 12) return { order: 'mdy', certain: true, relevant }
  }
  return { order: 'dmy', certain: !relevant, relevant }
}
