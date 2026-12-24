import type { Column, SemanticMapping } from './types'

const MEASURE_NAMES = [/^visits?$/i, /sessions?/i, /page.?views?|^views?$/i, /visitors?|users?/i, /amount|revenue|total|sales/i, /count|quantity|qty/i]
const FLOW_NAMES = [/source/i, /referr?er|channel|medium/i, /campaign|origin/i]
const BRANCH_NAMES = [/page|path|url/i, /category|product|type/i, /name|title/i]
const ID_NAME = /(^|[_\s.])id$|^id$|uuid|zip|phone|year/i

const distinctCount = (column: Column): number => new Set(column.values.filter((v) => v !== null)).size

const firstMatch = (columns: Column[], patterns: RegExp[]): Column | undefined => {
  for (const pattern of patterns) {
    const found = columns.find((c) => pattern.test(c.name))
    if (found) return found
  }
  return undefined
}

/** A first guess, from names and types. The person can change it before the dataset enters the universe. */
export function suggestMapping(columns: Column[]): SemanticMapping {
  const time = columns.find((c) => c.type === 'date')
  const numbers = columns.filter((c) => c.type === 'number' && !ID_NAME.test(c.name))
  const measure = firstMatch(numbers, MEASURE_NAMES) ?? numbers[0]

  // A category repeats. A text column where every value differs is a label, not a category.
  const categories = columns.filter((c) => {
    if (c.type !== 'text' && c.type !== 'boolean') return false
    const distinct = distinctCount(c)
    return distinct >= 2 && distinct <= Math.max(12, c.values.length * 0.5)
  })
  const flow = firstMatch(categories, FLOW_NAMES)
  const rest = categories.filter((c) => c !== flow)
  const branch = firstMatch(rest, BRANCH_NAMES) ?? rest[0]
  return {
    time: time?.key ?? null,
    measure: measure?.key ?? null,
    branch: branch?.key ?? null,
    flow: flow?.key ?? null,
  }
}
