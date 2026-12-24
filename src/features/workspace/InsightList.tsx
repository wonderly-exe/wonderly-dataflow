import type { Insight } from '../../data/insights'

export function InsightList({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) return <p className="text-soft">No rule found anything worth your attention.</p>
  return (
    <ul className="divide-y divide-line">
      {insights.map((i) => (
        <li key={i.id} className="py-3 first:pt-0">
          <p className="font-medium">{i.title}</p>
          <p className="text-sm text-soft">{i.detail}</p>
          <details className="mt-1 text-sm text-mute">
            <summary className="inline-block min-h-6 hover:text-ink">How this was computed</summary>
            <p className="max-w-[65ch] pt-1 text-soft">{i.method}</p>
          </details>
        </li>
      ))}
    </ul>
  )
}
