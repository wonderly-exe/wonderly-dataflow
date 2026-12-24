import type { Origin } from '../data/types'

/** Says where numbers come from: generated, or read from a service. Files a person imported need no tag. */
export function DemoTag({ origin }: { origin: Origin }) {
  if (origin === 'demo') return <span className="tag-demo" title="Generated records for a fictional project. Not real analytics.">DEMO DATA</span>
  if (origin === 'live') return <span className="tag-demo tag-live" title="Real records, read from the service itself.">REAL DATA</span>
  return null
}
