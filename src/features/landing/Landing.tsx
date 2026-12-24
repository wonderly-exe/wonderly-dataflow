import { ArrowDown } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'wouter'
import { formatNumber } from '../../data/format'
import { DEMO_UNIVERSE, useStore } from '../../state/useStore'
import type { LayoutName } from '../../universe/model/layouts'
import type { Framing, Pose } from '../../universe/scene/CameraRig'
import { DemoTag } from '../../ui/DemoTag'
import { DropZone } from '../../ui/DropZone'

interface Scene {
  layout: LayoutName
  focus: number
  framing: Framing
  labels: 'none' | 'systems' | 'all'
}

/** Low and close: one system in front, the others receding behind it. */
const HERO: Pose = { direction: [0.95, 0.4, 0.6], target: [-2.6, 0.9, -1.2], half: [7.4, 5], anchor: 0 }

/** What the live scene shows behind each part of the page. */
export const SCENES: Scene[] = [
  { layout: 'constellation', focus: -1, framing: { x: 0.21, y: -0.05, zoom: 1, pose: HERO }, labels: 'none' },
  { layout: 'table', focus: -1, framing: { x: 0.12, y: 0, zoom: 1.35 }, labels: 'none' },
  { layout: 'constellation', focus: 0, framing: { x: 0.23, y: 0, zoom: 1.35 }, labels: 'all' },
  { layout: 'timeline', focus: -1, framing: { x: 0.25, y: -0.02, zoom: 1.2 }, labels: 'none' },
  { layout: 'flow', focus: -1, framing: { x: 0.24, y: 0, zoom: 1.12 }, labels: 'none' },
  { layout: 'constellation', focus: -1, framing: { x: 0, y: 0.16, zoom: 0.95 }, labels: 'none' },
]

function Chapter({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="display max-w-[12ch] text-[clamp(2rem,4.2vw,3.6rem)]">{title}</h2>
      <div className="mt-5 max-w-[42ch] space-y-3 text-[1.0625rem] text-soft">{children}</div>
    </>
  )
}

export function Landing({ onScene }: { onScene: (index: number) => void }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [, navigate] = useLocation()
  // The story is told with the demo, whatever source is open in the universe.
  const { systems } = DEMO_UNIVERSE
  const set = useStore((s) => s.set)
  const rows = systems.reduce((a, s) => a + (s.dataset?.rowCount ?? 0), 0)
  const first = systems[0]

  useEffect(() => {
    const root = scroller.current
    if (!root) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) onScene(Number((e.target as HTMLElement).dataset.scene))
      },
      { root, rootMargin: '-50% 0px -50% 0px' },
    )
    root.querySelectorAll('[data-scene]').forEach((s) => observer.observe(s))
    return () => observer.disconnect()
  }, [onScene])

  const chapter = 'relative flex min-h-full flex-col justify-end px-5 pb-16 sm:px-10 md:justify-center md:pb-0 lg:px-[7vw]'
  return (
    <>
    <div className="landing-scrim absolute inset-0" aria-hidden />
    <div ref={scroller} className="relative pointer-events-auto h-full overflow-y-auto overscroll-contain" tabIndex={-1}>
      <section data-scene={0} className={chapter}>
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.25, ease: [0.2, 0.7, 0.2, 1] }}>
          <h1 className="display max-w-[11ch] text-[clamp(2.6rem,6.1vw,5.6rem)]">Turn your data into something you can explore.</h1>
          <p className="mt-6 max-w-[40ch] text-[1.0625rem] text-soft">
            Every point of light here is one row of a dataset. You are looking at {formatNumber(rows)} of them.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary min-h-12 px-6 text-base" onClick={() => navigate('/universe')}>
              Enter the universe
            </button>
            <button type="button" className="btn min-h-12 px-5 text-base" onClick={() => set({ connectOpen: 'github' })}>
              Explore a GitHub account
            </button>
          </div>
          <p className="mt-8 flex flex-wrap items-center gap-2 text-sm text-mute">
            <DemoTag origin="demo" /> Fictional projects with generated records
          </p>
        </motion.div>
        <ArrowDown className="absolute bottom-6 left-1/2 hidden size-5 -translate-x-1/2 text-mute md:block" aria-hidden />
      </section>

      <section data-scene={1} className={chapter}>
        <Chapter title="It starts as a table.">
          <p>{formatNumber(rows)} records in the order they arrived. Each keeps its own light: the brighter the point, the larger its value.</p>
        </Chapter>
      </section>

      <section data-scene={2} className={chapter}>
        <Chapter title="Rows find their project.">
          <p>The ring is time, with one bar for each day. Inside it, every lane is a page. This is {first?.name}.</p>
          <p>
            An <span className="text-amber">amber bar</span> is a day that broke its own pattern. An opening in the ring is a day with no
            record. Unknown is never drawn as zero.
          </p>
        </Chapter>
      </section>

      <section data-scene={3} className={chapter}>
        <Chapter title="Rings unroll into a timeline.">
          <p>The same bars, on one shared calendar. Growth, weekends and sudden days line up across every project.</p>
        </Chapter>
      </section>

      <section data-scene={4} className={chapter}>
        <Chapter title="Then follow the current.">
          <p>Each row travels from the source that sent it, through its project, to the page it reached.</p>
        </Chapter>
      </section>

      <section data-scene={5} className="flex min-h-full flex-col items-center justify-end px-5 pb-14 text-center">
        <h2 className="display text-[clamp(2.2rem,5vw,4.2rem)]">Now bring your own.</h2>
        <div className="mt-7 w-full max-w-md">
          <DropZone onDone={(id) => navigate(`/explorer/${id}`)} />
          <button type="button" className="btn mt-3 min-h-11 w-full" onClick={() => set({ connectOpen: 'github' })}>Or connect GitHub, an API or public data</button>
        </div>
        <button type="button" className="btn btn-primary mt-4 min-h-12 px-6 text-base" onClick={() => navigate('/universe')}>
          Enter the universe
        </button>
      </section>
    </div>
    </>
  )
}
