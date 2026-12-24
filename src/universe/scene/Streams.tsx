import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CubicBezierCurve3, ShaderMaterial, TubeGeometry, Vector3 } from 'three'
import type { Mark } from '../../state/useStore'
import type { LayoutName, Vec3 } from '../model/layouts'
import type { UniverseModel } from '../model/system'
import type { Layouts } from './blend'
import { morph } from './morph'

const vertexShader = /* glsl */ `
  attribute vec4 aStream; // along, share, system, hub
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlong;
  varying float vShare;
  varying float vLit;
  uniform float uFocus;
  uniform float uHub;
  void main() {
    vColor = aColor;
    vAlong = aStream.x;
    vShare = aStream.y;
    bool dim = (uFocus >= 0.0 && abs(aStream.z - uFocus) > 0.5) || (uHub >= 0.0 && abs(aStream.w - uHub) > 0.5);
    vLit = dim ? 0.08 : (uHub >= 0.0 || uFocus >= 0.0 ? 1.9 : 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlong;
  varying float vShare;
  varying float vLit;
  uniform float uTime;
  uniform float uOpacity;
  void main() {
    float pulse = pow(0.5 + 0.5 * sin((vAlong * 5.0 - uTime * 0.55) * 6.28318), 6.0);
    float ends = smoothstep(0.0, 0.08, vAlong) * smoothstep(1.0, 0.86, vAlong);
    float light = (0.1 + 0.34 * vShare + pulse * (0.12 + 0.75 * vShare)) * ends;
    gl_FragColor = vec4(vColor * light * vLit * uOpacity, 1.0);
    #include <colorspace_fragment>
  }
`

const SEGMENTS = 36
const SIDES = 5

/** With one stream per object there are dozens, so each one is finer. */
const FINE = 0.4

interface Link {
  from: Vec3
  to: Vec3
  share: number
  system: number
  hub: number
  color: string
}

function curveFor({ from, to }: Link, layout: LayoutName): CubicBezierCurve3 {
  const a = new Vector3(...from)
  const b = new Vector3(...to)
  if (layout === 'flow') {
    const mid = (a.x + b.x) / 2
    return new CubicBezierCurve3(a, new Vector3(mid, a.y, a.z), new Vector3(mid, b.y, b.z), b)
  }
  const lift = 2.2 + a.distanceTo(b) * 0.12
  return new CubicBezierCurve3(
    a,
    a.clone().lerp(b, 0.3).setY(a.y + lift),
    a.clone().lerp(b, 0.8).setY(b.y + lift),
    b.clone().setY(b.y + 0.3),
  )
}

/** Merges all tubes into one geometry, so every stream is a single draw call. */
function mergeLinks(links: Link[], layout: LayoutName, scale: number): BufferGeometry {
  const ring = SIDES + 1
  const per = (SEGMENTS + 1) * ring
  const position = new Float32Array(links.length * per * 3)
  const stream = new Float32Array(links.length * per * 4)
  const colors = new Float32Array(links.length * per * 3)
  const index: number[] = []
  links.forEach((link, l) => {
    const tube = new TubeGeometry(curveFor(link, layout), SEGMENTS, layout === 'flow' ? 0.015 + 0.16 * link.share * scale : 0.01 + 0.06 * link.share * scale, SIDES)
    const offset = l * per
    position.set(tube.getAttribute('position').array, offset * 3)
    const color = new Color(link.color)
    for (let v = 0; v < per; v++) {
      stream.set([Math.floor(v / ring) / SEGMENTS, link.share * scale, link.system, link.hub], (offset + v) * 4)
      colors.set([color.r, color.g, color.b], (offset + v) * 3)
    }
    for (const i of tube.index!.array) index.push(i + offset)
    tube.dispose()
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('aStream', new BufferAttribute(stream, 4))
  g.setAttribute('aColor', new BufferAttribute(colors, 3))
  g.setIndex(index)
  return g
}

function linksFor(model: UniverseModel, layouts: Layouts, name: LayoutName): Link[] {
  const layout = layouts[name]
  const hubIndex = new Map(model.hubs.map((h, i) => [h.key, i]))
  return model.systems.flatMap((system, s) => {
    const place = layout.systems[s]!
    const flowSum = system.flows.reduce((a, f) => a + f.value, 0) || 1
    const incoming = system.flows.flatMap((f): Link[] => {
      const hub = hubIndex.get(f.key)
      if (hub === undefined || f.value === 0) return []
      return [{ from: layout.hubs[hub]!, to: place.center, share: f.value / flowSum, system: s, hub, color: system.color }]
    })
    if (name !== 'flow') return incoming
    const branchSum = system.branches.reduce((a, b) => a + b.value, 0) || 1
    const outgoing = system.branches.map((b, i): Link => ({
      from: place.center, to: place.branches[i]!, share: b.value / branchSum, system: s, hub: -1, color: system.color,
    }))
    return [...incoming, ...outgoing]
  })
}

interface StreamsProps {
  model: UniverseModel
  layouts: Layouts
  layout: 'constellation' | 'flow'
  focus: number
  hover: Mark | null
  still: boolean
}

/** Volume from each hub to each system. Width and light follow the share of that system's total. */
export function Streams({ model, layouts, layout, focus, hover, still }: StreamsProps) {
  const geometry = useMemo(() => mergeLinks(linksFor(model, layouts, layout), layout, model.kind === 'entities' ? FINE : 1), [model, layouts, layout])
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uFocus: { value: -1 }, uHub: { value: -1 } },
      }),
    [],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  useFrame((_, delta) => {
    const u = material.uniforms
    if (!still) u.uTime!.value += Math.min(delta, 0.05)
    const w = morph.weight(layout)
    u.uOpacity!.value = w > 0.55 ? (w - 0.55) / 0.45 : 0
    u.uFocus!.value = hover?.kind === 'system' ? hover.system : focus
    u.uHub!.value = hover?.kind === 'hub' ? hover.index : -1
    material.visible = w > 0.55
  })
  return <mesh geometry={geometry} material={material} raycast={() => null} frustumCulled={false} />
}
