import { CircleHelp, Rotate3d } from 'lucide-react'
import { useState } from 'react'
import { formatNumber } from '../../data/format'
import { useWide } from '../../lib/useMedia'
import { hasWebGL } from '../../lib/webgl'
import { useSnapshot, useStore, type Perspective, type Quality } from '../../state/useStore'
import { MAX_POINTS } from '../../universe/model/points'
import { Segmented } from '../../ui/Segmented'
import { EmptySource } from './EmptySource'
import { Inspector } from './Inspector'
import { SourceSwitcher } from './SourceSwitcher'
import { SystemList } from './SystemList'
import { readingFor } from './reading'

const VIEWS: { value: Perspective | '2d'; label: string }[] = [
  { value: 'constellation', label: 'Constellation' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'flow', label: 'Flow' },
  { value: '2d', label: '2D' },
]

interface HudProps {
  flat: boolean
  onOpen: (systemId: string) => void
  onReset: () => void
}

/** The controls around the universe. Everything the canvas offers is also here for the keyboard. */
export function Hud({ flat, onOpen, onReset }: HudProps) {
  const { systems } = useStore((s) => s.universe)
  const perspective = useStore((s) => s.perspective)
  const setPerspective = useStore((s) => s.setPerspective)
  const quality = useStore((s) => s.quality)
  const set = useStore((s) => s.set)
  const wide = useWide()
  const [help, setHelp] = useState(false)
  const snapshot = useSnapshot()
  const rows = systems.reduce((a, s) => a + (s.entity ? 0 : (s.dataset?.rowCount ?? 0)), 0)

  const change = (view: Perspective | '2d'): void => {
    if (view === '2d') set({ flat: true })
    else {
      set({ flat: false })
      setPerspective(view)
    }
  }
  const reading = readingFor(perspective, snapshot)

  return (
    <div className="absolute inset-0 px-4 pt-18 pb-4 sm:px-6 sm:pb-6">
      <h1 className="sr-only">Universe</h1>
      {!flat && (
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <section aria-label="What is shown" className="pointer-events-auto flex min-w-0 flex-col gap-2 md:max-h-[calc(100vh-11.5rem)] md:w-72">
            <SourceSwitcher />
            {systems.length > 0 ? (
              <div className={snapshot ? 'flex min-h-0 flex-col md:rounded-[14px] md:border md:border-line md:bg-surface/88 md:p-2 md:backdrop-blur-md' : 'contents'}>
                <SystemList onOpen={onOpen} />
              </div>
            ) : <EmptySource />}
            {rows > MAX_POINTS && <p className="px-2 text-sm text-mute">Showing an even sample of {formatNumber(MAX_POINTS)} rows as points. Bars and totals use all of them.</p>}
          </section>
          <div className="hidden md:block">
            <Inspector onOpen={onOpen} />
          </div>
        </div>
      )}

      {help && !flat && (
        <section aria-label="How to read this view" className="panel pointer-events-auto absolute right-4 bottom-20 left-4 p-4 sm:left-auto sm:w-88 md:right-auto md:left-6">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {reading.map(([term, text]) => (
              <div key={term} className="contents">
                <dt className={`font-semibold ${term === 'Amber' ? 'text-amber' : ''}`}>{term}</dt>
                <dd className="text-soft">{text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 border-t border-line pt-3 text-sm text-mute">Drag to orbit, scroll to zoom, right-drag to pan. {snapshot ? 'Select an object to see its data.' : 'Select a project to open it.'}</p>
        </section>
      )}

      {!wide && !flat && (
        <div className="absolute inset-x-4 bottom-20 md:hidden">
          <Inspector onOpen={onOpen} />
        </div>
      )}

      <div className="pointer-events-auto absolute inset-x-4 bottom-4 flex items-center justify-center gap-2 sm:inset-x-6 sm:bottom-6 md:justify-between">
        {flat ? (
          <span className="hidden w-44 md:block" />
        ) : (
          <button type="button" aria-pressed={help} aria-label="How to read this view" onClick={() => setHelp(!help)} className="btn px-3 aria-pressed:bg-line">
            <CircleHelp className="size-4" aria-hidden />
            <span className="hidden md:inline">How to read this</span>
          </button>
        )}
        <Segmented
          label="Perspective"
          options={hasWebGL ? VIEWS : VIEWS.slice(-1)}
          value={flat ? '2d' : perspective}
          onChange={change}
        />
        {flat ? (
          <span className="hidden w-44 md:block" />
        ) : (
          <div className="hidden items-center gap-2 md:flex">
            <label className="text-sm text-mute" htmlFor="quality">Quality</label>
            <select id="quality" className="field pr-1" value={quality} onChange={(e) => set({ quality: e.target.value as Quality, qualityLocked: true })}>
              <option value="low">Low</option>
              <option value="balanced">Balanced</option>
              <option value="high">High</option>
            </select>
            <button type="button" className="btn px-3" onClick={onReset} title="Bring the camera back">
              <Rotate3d className="size-4" aria-hidden /> Reset view
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
