import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import type { ImportReport as Report } from '../../data/types'

export function ImportReport({ report }: { report: Report }) {
  const { issues } = report
  const warnings = issues.filter((i) => i.level !== 'info').length
  if (issues.length === 0) {
    return <p className="flex items-center gap-2 text-sm text-soft"><CircleCheck className="size-4 text-signal" aria-hidden /> Every value was read as it is.</p>
  }
  return (
    <details className="rounded-xl border border-line bg-surface text-sm" open={warnings > 0 && issues.length <= 3}>
      <summary className="flex min-h-10 items-center gap-2 px-3">
        {warnings ? <CircleAlert className="size-4 text-amber" aria-hidden /> : <Info className="size-4 text-mute" aria-hidden />}
        {issues.length} {issues.length === 1 ? 'note' : 'notes'} from the import
      </summary>
      <ul className="max-h-44 space-y-2 overflow-y-auto border-t border-line px-3 py-3">
        {issues.map((i, n) => (
          <li key={n}>
            {i.message}{i.count !== undefined && <span className="text-mute"> ({i.count.toLocaleString('en')})</span>}
            {i.examples && <span className="block text-mute">For example {i.examples.join(', ')}</span>}
          </li>
        ))}
      </ul>
    </details>
  )
}
