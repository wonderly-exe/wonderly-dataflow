import { CircleHelp, Rotate3d } from 'lucide-react'
import { useState } from 'react'
import { formatCompact, formatNumber } from '../../data/format'
import { useWide } from '../../lib/useMedia'
import { hasWebGL } from '../../lib/webgl'
import { useStore, type Perspective, type Quality } from '../../state/useStore'
import { MAX_POINTS } from '../../universe/model/points'
import { DemoTag } from '../../ui/DemoTag'
import { Segmented } from '../../ui/Segmented'
import { Inspector } from './Inspector'

const VIEWS: { value: Perspective | '2d'; label: string }[] = [
  { value: 'constellation', label: 'Constellation' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'flow', label: 'Flow' },
  { value: '2d', label: '2D' },
]

const READING: Record<Perspective, [string, string][]> = {
  constellation: [
    ['System', 'A project. Its core grows with its total.'],
    ['Ring', 'Time, clockwise. One bar per day, scaled to the project’s own best day.'],
    ['Lane', 'A page. Each point is one row.'],
    ['Stream', 'Traffic from a source. Wider means a larger share.'],
  ],
  timeline: [
    ['Bar', 'One day, on a calendar shared by all projects. Heights are scaled within each project.'],
    ['Lane', 'A page. Each point is one row.'],
    ['Opening', 'A day with no record. It is unknown, not zero.'],
  ],
  flow: [
    ['Left', 'Sources. Middle: projects. Right: pages.'],
    ['Stream', 'Width is the share of that project’s total.'],
    ['Point', 'One row on its way. Brighter means larger.'],
  ],
}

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
  const showDemo = useStore((s) => s.showDemo)
  const set = useStore((s) => s.set)
  const wide = useWide()
  const [help, setHelp] = useState(false)
  const rows = systems.reduce((a, s) => a + (s.dataset?.rowCount ?? 0), 0)
  const hasDemo = systems.some((s) => s.origin === 'demo')

  const change = (view: Perspective | '2d'): void => {
    if (view === '2d') set({ flat: true })
    else {
      set({ flat: false })
      setPerspective(view)
    }
  }
  const reading = [...READING[perspective], ['Amber', 'A day far outside its weekday’s usual range.']]

  return (
    <div className="absolute inset-0 px-4 pt-18 pb-4 sm:px-6 sm:pb-6">
      <h1 className="sr-only">Universe</h1>
      {!flat && (
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <section aria-label="Projects" className="pointer-events-auto min-w-0 md:w-60">
            <div className="mb-1 hidden items-center gap-2 px-2 text-sm text-mute md:flex">
              {formatNumber(rows)} rows
              {hasDemo && <DemoTag origin="demo" />}
            </div>
            <ul className="flex gap-1 overflow-x-auto md:grid md:gap-0">
              {systems.map((s, i) => (
                <li key={s.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpen(s.id)}
                    onPointerEnter={() => set({ hover: { kind: 'system', system: i } })}
                    onPointerLeave={() => set({ hover: null })}
                    onFocus={() => set({ hover: { kind: 'system', system: i } })}
                    onBlur={() => set({ hover: null })}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm hover:bg-raised"
                  >
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={s.dataset ? { background: s.color } : { border: `1.5px dashed ${s.color}` }}
                      aria-hidden
                    />
                    <span className="truncate font-medium">{s.name}</span>
                    <span className="ml-auto hidden text-mute md:inline">{s.total === null ? 'no source' : formatCompact(s.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {systems.length === 0 && (
              <p className="panel p-4 text-soft">Your universe is empty. Import a file in the Explorer, or show the demo projects in Sources.</p>
            )}
            {rows > MAX_POINTS && (
              <p className="mt-2 px-2 text-xs text-mute">Points show an even sample of the rows. Bars and totals use all of them.</p>
            )}
            {!showDemo && systems.length > 0 && <p className="mt-2 px-2 text-xs text-mute">Demo projects are hidden.</p>}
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
          <p className="mt-3 border-t border-line pt-3 text-sm text-mute">Drag to orbit, scroll to zoom, right-drag to pan. Select a project to open it.</p>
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
