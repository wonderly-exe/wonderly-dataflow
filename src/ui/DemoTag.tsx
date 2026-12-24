import type { Origin } from '../data/types'

export const DemoTag = ({ origin }: { origin: Origin }) =>
  origin === 'demo' ? (
    <span className="tag-demo" title="Generated records for a fictional project. Not real analytics.">
      DEMO DATA
    </span>
  ) : null
