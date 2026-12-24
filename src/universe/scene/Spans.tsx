import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, LineBasicMaterial, type LineSegments } from 'three'
import { timelineX } from '../model/layouts'
import type { UniverseModel } from '../model/system'
import type { Layouts } from './blend'
import { morph } from './morph'

/** The life of each object in the timeline: a line from its start to its last activity, with a tick at the end. */
export function Spans({ model, layouts, focus }: { model: UniverseModel; layouts: Layouts; focus: number }) {
  const lines = useRef<LineSegments>(null)
  const geometry = useMemo(() => {
    const position: number[] = []
    const color: number[] = []
    model.systems.forEach((system, i) => {
      const span = system.entity?.span
      const place = layouts.timeline.systems[i]
      if (!span || !place) return
      const [, y, z] = place.center
      const from = timelineX(model, span.from) + place.ring
      const to = Math.max(from, timelineX(model, span.to))
      position.push(from, y, z, to, y, z, to, y, z - 0.16, to, y, z + 0.16)
      const c = new Color(system.color).multiplyScalar(focus >= 0 && focus !== i ? 0.15 : 0.8)
      for (let v = 0; v < 4; v++) color.push(c.r, c.g, c.b)
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
    return g
  }, [model, layouts, focus])
  const material = useMemo(() => new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  useFrame(() => {
    if (!lines.current) return
    const w = morph.weight('timeline')
    material.opacity = Math.max(0, (w - 0.5) * 2)
    lines.current.visible = w > 0.5
  })
  return <lineSegments ref={lines} geometry={geometry} material={material} raycast={() => null} frustumCulled={false} />
}
