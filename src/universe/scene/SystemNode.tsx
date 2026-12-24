import { Billboard } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AdditiveBlending, Color, ShaderMaterial, type Group, type Mesh } from 'three'
import { formatCompact } from '../../data/format'
import type { Mark } from '../../state/useStore'
import { LAYOUTS } from '../model/layouts'
import type { SystemModel } from '../model/system'
import { blendNumber, placeAt, placesOf, type Layouts } from './blend'
import { Label } from './Label'
import { morph } from './morph'

const coreVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-view.xyz);
    gl_Position = projectionMatrix * view;
  }
`
const coreFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLight;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float facing = max(dot(vNormal, vView), 0.0);
    vec3 heart = mix(uColor, vec3(1.0), 0.35 + 0.65 * pow(facing, 3.0)) * (0.35 + 0.8 * pow(facing, 1.6));
    vec3 rim = uColor * pow(1.0 - facing, 1.5) * 1.1;
    gl_FragColor = vec4((heart + rim) * uLight, 1.0);
    #include <colorspace_fragment>
  }
`
const haloFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLight;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float near = pow(max(0.0, 1.0 - d), 4.0);
    float far = pow(max(0.0, 1.0 - d), 1.8);
    gl_FragColor = vec4(uColor * (near * 1.15 + far * 0.05) * uLight, 1.0);
    #include <colorspace_fragment>
  }
`
const haloVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

interface SystemNodeProps {
  index: number
  system: SystemModel
  layouts: Layouts
  dimmed: boolean
  active: boolean
  labelled: boolean
  onHover: (mark: Mark | null) => void
  onOpen: () => void
}

/** The core of one project: its light, its ring line and its name. */
export function SystemNode({ index, system, layouts, dimmed, active, labelled, onHover, onOpen }: SystemNodeProps) {
  const group = useRef<Group>(null)
  const core = useRef<Mesh>(null)
  const halo = useRef<Group>(null)
  const ring = useRef<Mesh>(null)
  const label = useRef<Group>(null)
  const seen = useRef('')
  const connected = system.dataset !== null

  const places = useMemo(
    () => ({
      center: placesOf(layouts, (l) => l.systems[index]?.center),
      label: placesOf(layouts, (l) => l.systems[index]?.label),
      core: LAYOUTS.map((n) => layouts[n].systems[index]!.core),
      ring: LAYOUTS.map((n) => layouts[n].systems[index]!.ring),
    }),
    [layouts, index],
  )
  const materials = useMemo(() => {
    const uniforms = { uColor: { value: new Color(system.color) }, uLight: { value: 1 } }
    return {
      core: new ShaderMaterial({ vertexShader: coreVertex, fragmentShader: coreFragment, uniforms }),
      halo: new ShaderMaterial({
        vertexShader: haloVertex, fragmentShader: haloFragment, uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      }),
      uniforms,
    }
  }, [system.color])

  useFrame((_, delta) => {
    const goal = active ? 1.35 : dimmed ? 0.12 : 1
    const light = materials.uniforms.uLight
    light.value += (goal - light.value) * Math.min(1, delta * 7)
    const key = `${morph.version}`
    if (key === seen.current || !group.current || !label.current) return
    seen.current = key
    placeAt(group.current, places.center)
    placeAt(label.current, places.label)
    const radius = Math.max(0.001, blendNumber(places.core))
    core.current?.scale.setScalar(radius)
    halo.current?.scale.setScalar(radius * 11)
    ring.current?.scale.setScalar(Math.max(0.001, blendNumber(places.ring)))
    group.current.visible = morph.weight('table') < 0.98
  })

  const handlers = {
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      onHover({ kind: 'system', system: index })
    },
    onPointerOut: () => onHover(null),
    onClick: (e: { stopPropagation: () => void; delta: number }) => {
      e.stopPropagation()
      if (e.delta < 5) onOpen()
    },
  }

  return (
    <>
      <group ref={group}>
        {connected ? (
          <>
            <mesh ref={core} material={materials.core} raycast={() => null}>
              <sphereGeometry args={[1, 32, 24]} />
            </mesh>
            <Billboard ref={halo}>
              <mesh material={materials.halo} raycast={() => null}>
                <planeGeometry />
              </mesh>
            </Billboard>
          </>
        ) : (
          <mesh ref={core} raycast={() => null}>
            <icosahedronGeometry args={[1, 1]} />
            <meshBasicMaterial color={system.color} wireframe transparent opacity={dimmed ? 0.12 : 0.6} />
          </mesh>
        )}
        <mesh ref={ring} rotation-x={-Math.PI / 2} raycast={() => null}>
          {connected ? <ringGeometry args={[0.994, 1.006, 128]} /> : <DashedRing />}
          <meshBasicMaterial color={system.color} transparent opacity={dimmed ? 0.06 : connected ? 0.28 : 0.5} depthWrite={false} side={2} />
        </mesh>
        <mesh {...handlers} layers={1}>
          <sphereGeometry args={[1.05, 12, 8]} />
        </mesh>
      </group>
      <group ref={label}>
        <Label
          className={`node-label ${labelled ? '' : 'is-hidden'} ${dimmed ? 'is-dim' : ''}`}
          title={system.name}
          detail={system.total === null ? 'No data source' : `${formatCompact(system.total)} ${system.measureName}`}
        />
      </group>
    </>
  )
}

/** Twenty-four short arcs: a ring that is visibly incomplete, for a project with nothing connected. */
function DashedRing() {
  const { positions, indices } = useMemo(() => {
    const p: number[] = []
    const i: number[] = []
    const dashes = 24
    for (let d = 0; d < dashes; d++) {
      const a = (d / dashes) * Math.PI * 2
      const b = a + (Math.PI * 2 * 0.5) / dashes
      const base = p.length / 3
      for (const angle of [a, b]) for (const r of [0.985, 1.015]) p.push(Math.cos(angle) * r, Math.sin(angle) * r, 0)
      i.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    }
    return { positions: new Float32Array(p), indices: new Uint16Array(i) }
  }, [])
  return (
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      <bufferAttribute attach="index" args={[indices, 1]} />
    </bufferGeometry>
  )
}
