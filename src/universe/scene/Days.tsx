import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, Color, InstancedMesh, MeshBasicMaterial, Object3D, ShaderMaterial, Sphere, Vector3 } from 'three'
import type { Mark } from '../../state/useStore'
import { LAYOUTS } from '../model/layouts'
import type { UniverseModel } from '../model/system'
import type { Layouts } from './blend'
import { morph } from './morph'

const UNUSUAL = new Color('#ffcf8a')
const STRIDE = 6 // x, y, z, yaw, height, width
/** Hit targets live on their own layer: the raycaster sees them and the camera does not. */
export const HIT_LAYER = 1

const vertexShader = /* glsl */ `
  varying vec3 vColor;
  varying float vHeight;
  varying float vFace;
  varying float vFade;
  void main() {
    vColor = instanceColor;
    vHeight = position.y;
    vFace = 0.72 + 0.28 * abs(normal.z);
    vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    // Distance dims the light, which is what gives the scene its depth.
    vFade = clamp(1.35 + view.z * 0.0115, 0.3, 1.0);
    gl_Position = projectionMatrix * view;
  }
`
const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vHeight;
  varying float vFace;
  varying float vFade;
  void main() {
    // Nearly dark at the base and hot at the tip: the value is at the tip, so the light is too.
    float body = 0.05 + 0.5 * vHeight * vHeight;
    float tip = smoothstep(0.9, 1.0, vHeight);
    gl_FragColor = vec4((vColor * (body * vFace + tip * 0.85) + tip * 0.12 * length(vColor)) * vFade, 1.0);
    #include <colorspace_fragment>
  }
`

interface DayRef {
  system: number
  index: number
  t: number
}

interface DaysProps {
  model: UniverseModel
  layouts: Layouts
  hover: Mark | null
  selection: Mark | null
  focus: number
  range: { from: number; to: number } | null
  onHover: (mark: Mark | null) => void
  onSelect: (mark: Mark) => void
}

const isDay = (mark: Mark | null, day: DayRef): boolean => mark?.kind === 'day' && mark.system === day.system && mark.index === day.index

/** One bar per time bucket, for all systems, in one draw call. */
export function Days({ model, layouts, hover, selection, focus, range, onHover, onSelect }: DaysProps) {
  const mesh = useRef<InstancedMesh>(null)
  const hits = useRef<InstancedMesh>(null)
  const seen = useRef(-1)

  const { days, places } = useMemo(() => {
    const list: DayRef[] = model.systems.flatMap((s, system) => s.series.map((p, index) => ({ system, index, t: p.t })))
    const data = LAYOUTS.map((name) => {
      const out = new Float32Array(list.length * STRIDE)
      list.forEach((d, i) => {
        const bar = layouts[name].systems[d.system]!.bars[d.index]!
        out.set([...bar.position, bar.yaw, bar.height, bar.width], i * STRIDE)
      })
      return out
    })
    return { days: list, places: data }
  }, [model, layouts])

  const geometry = useMemo(() => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [])
  const material = useMemo(() => new ShaderMaterial({ vertexShader, fragmentShader }), [])
  const hitMaterial = useMemo(() => new MeshBasicMaterial(), [])

  useEffect(() => {
    seen.current = -1
    for (const m of [mesh.current, hits.current]) if (m) m.boundingSphere = new Sphere(new Vector3(), 1e4)
    hits.current?.layers.set(HIT_LAYER)
  }, [days])

  // Before the first frame: a mesh that is drawn once without colors gets a shader without them.
  useLayoutEffect(() => {
    const target = mesh.current
    if (!target) return
    const color = new Color()
    days.forEach((day, i) => {
      const system = model.systems[day.system]!
      color.set(system.unusual.has(day.t) ? UNUSUAL : system.color)
      const active = isDay(hover, day) || isDay(selection, day)
      const outside = range !== null && (day.t < range.from || day.t > range.to)
      if (active) color.lerp(new Color('#ffffff'), 0.6).multiplyScalar(1.8)
      else if (focus >= 0 && day.system !== focus) color.multiplyScalar(0.14)
      else if (focus >= 0 && outside) color.multiplyScalar(0.2)
      target.setColorAt(i, color)
    })
    if (target.instanceColor) target.instanceColor.needsUpdate = true
  }, [days, model, hover, selection, focus, range])

  const dummy = useMemo(() => new Object3D(), [])
  useFrame(() => {
    if (seen.current === morph.version || !mesh.current || !hits.current) return
    seen.current = morph.version
    const w = morph.eased
    const v = [0, 0, 0, 0, 0, 0]
    for (let i = 0; i < days.length; i++) {
      for (let k = 0; k < STRIDE; k++) {
        const o = i * STRIDE + k
        v[k] = places[0]![o]! * w[0]! + places[1]![o]! * w[1]! + places[2]![o]! * w[2]! + places[3]![o]! * w[3]!
      }
      const height = v[4]!
      const width = v[5]!
      dummy.position.set(v[0]!, v[1]!, v[2]!)
      dummy.rotation.y = v[3]!
      dummy.scale.set(height > 0.012 ? width : 0, height, width)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
      // A thin bar is hard to point at. Its target fills its slot and has a minimum height.
      dummy.scale.set(width * 1.8, height > 0 ? Math.max(height, 0.7) : 0, width * 1.8)
      dummy.updateMatrix()
      hits.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
    hits.current.instanceMatrix.needsUpdate = true
  })

  const toMark = (event: ThreeEvent<PointerEvent | MouseEvent>): Mark | null => {
    const day = event.instanceId === undefined ? undefined : days[event.instanceId]
    return day ? { kind: 'day', system: day.system, index: day.index } : null
  }
  if (days.length === 0) return null
  return (
    <group key={days.length}>
      <instancedMesh ref={mesh} args={[geometry, material, days.length]} raycast={() => null} />
      <instancedMesh
        ref={hits}
        args={[geometry, hitMaterial, days.length]}
        onPointerMove={(e) => {
          e.stopPropagation()
          onHover(toMark(e))
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          e.stopPropagation()
          const mark = toMark(e)
          if (mark && e.delta < 5) onSelect(mark)
        }}
      />
    </group>
  )
}
