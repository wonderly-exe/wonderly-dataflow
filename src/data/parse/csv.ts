import Papa from 'papaparse'
import type { ImportIssue } from '../types'
import { ImportError, type RawTable } from './build'

export function parseCsv(text: string): RawTable {
  if (text.includes('\u0000')) throw new ImportError('This is not a text file. Export it as CSV and try again.')
  const result = Papa.parse<string[]>(text, { skipEmptyLines: 'greedy' })
  const [headers, ...body] = result.data
  if (!headers) throw new ImportError('The file is empty.')

  const issues: ImportIssue[] = []
  const quoteError = result.errors.find((e) => e.type === 'Quotes')
  if (quoteError) {
    issues.push({
      level: 'warning',
      code: 'quotes',
      message: 'A quotation mark is not closed correctly, so some rows may be joined together. Check the table.',
      examples: [`near row ${(quoteError.row ?? 0) + 1}`],
    })
  }

  let width = headers.length
  let short = 0
  let long = 0
  for (const row of body) {
    if (row.length < headers.length) short++
    if (row.length > headers.length) long++
    if (row.length > width) width = row.length
  }
  if (short > 0) {
    issues.push({ level: 'warning', code: 'short-rows', message: 'Some rows have fewer values than there are columns. The rest count as missing.', count: short })
  }
  if (long > 0) {
    issues.push({ level: 'warning', code: 'long-rows', message: 'Some rows have more values than there are columns. The extra values are kept in unnamed columns.', count: long })
  }
  return { headers: Array.from({ length: width }, (_, i) => headers[i] ?? ''), rows: body, issues }
}
