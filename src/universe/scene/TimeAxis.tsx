import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, LineBasicMaterial, type LineSegments } from 'three'
import { formatMonth } from '../../data/format'
import { nextBucket, truncate } from '../../data/query'
import { TIMELINE_WIDTH, timelineRowZ, timelineX } from '../model/layouts'
import type { UniverseModel } from '../model/system'
import { Label } from './Label'
import { morph } from './morph'

const MAX_TICKS = 14

/** The ruler of the timeline perspective: a line per month and a baseline per project. */
export function TimeAxis({ model, labelled }: { model: UniverseModel; labelled: boolean }) {
  const lines = useRef<LineSegments>(null)
  const count = model.systems.length
  const front = timelineRowZ(count - 1, count) + 3.6
  const back = timelineRowZ(0, count) - 0.6

  const ticks = useMemo(() => {
    if (!model.domain) return []
    const { from, to } = model.domain
    const months: number[] = []
    for (let t = nextBucket(truncate(from, 'month'), 'month'); t <= to; t = nextBucket(t, 'month')) months.push(t)
    const every = Math.ceil(months.length / MAX_TICKS)
    return months.filter((_, i) => i % every === 0).map((t) => ({ x: timelineX(model, t), label: `${formatMonth(t)}${new Date(t).getUTCMonth() === 0 ? ` ${new Date(t).getUTCFullYear()}` : ''}` }))
  }, [model])

  const geometry = useMemo(() => {
    const p: number[] = []
    for (const { x } of ticks) p.push(x, 0, back, x, 0, front)
    for (let i = 0; i < count; i++) {
      const z = timelineRowZ(i, count)
      p.push(-TIMELINE_WIDTH / 2, 0, z, TIMELINE_WIDTH / 2, 0, z)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
    return g
  }, [ticks, count, back, front])
  const material = useMemo(() => new LineBasicMaterial({ color: '#7f96d6', transparent: true, depthWrite: false }), [])

  useFrame(() => {
    if (!lines.current) return
    const w = morph.weight('timeline')
    material.opacity = w * 0.3
    lines.current.visible = w > 0.02
  })
  return (
    <>
      <lineSegments ref={lines} geometry={geometry} material={material} raycast={() => null} />
      {ticks.map((t) => (
        <Label key={t.x} position={[t.x, 0, front + 0.5]} className={`mark-label side-below ${labelled ? '' : 'is-hidden'}`} title={t.label} />
      ))}
    </>
  )
}
