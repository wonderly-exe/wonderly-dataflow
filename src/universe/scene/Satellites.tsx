import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group, MeshBasicMaterial } from 'three'
import type { Mark } from '../../state/useStore'
import type { Vec3 } from '../model/layouts'
import type { UniverseModel } from '../model/system'
import { placeAt, placesOf, type Layouts } from './blend'
import { Label } from './Label'
import { morph } from './morph'

interface NodeProps {
  places: Vec3[]
  radius: number
  color: string
  label: string
  detail: string
  labelled: boolean
  dimmed: boolean
  active: boolean
  shape: 'sphere' | 'octahedron'
  rank?: number | undefined
  side: 'left' | 'right' | 'above' | 'below'
  /** Hidden in the table, and in the timeline when it has no place there. */
  inTimeline: boolean
  onHover: (over: boolean) => void
  onSelect: () => void
}

function CategoryNode(props: NodeProps) {
  const { places, radius, color, label, detail, labelled, dimmed, active, rank, shape, side, inTimeline, onHover, onSelect } = props
  const group = useRef<Group>(null)
  const material = useRef<MeshBasicMaterial>(null)
  useFrame(() => {
    if (!group.current || !material.current) return
    const hidden = morph.weight('table') + (inTimeline ? 0 : morph.weight('timeline'))
    const shown = Math.max(0, 1 - hidden * 1.4)
    placeAt(group.current, places)
    group.current.visible = shown > 0.01
    group.current.scale.setScalar(Math.max(0.001, radius * (active ? 1.35 : 1)))
    material.current.opacity = shown * (dimmed ? 0.12 : 1)
  })
  return (
    <group ref={group}>
      <mesh raycast={() => null}>
        {shape === 'sphere' ? <sphereGeometry args={[1, 16, 12]} /> : <octahedronGeometry args={[1.25, 0]} />}
        <meshBasicMaterial ref={material} color={active ? '#ffffff' : color} transparent wireframe={shape === 'octahedron' && !active} />
      </mesh>
      <mesh
        layers={1}
        onPointerOver={(e) => {
          e.stopPropagation()
          onHover(true)
        }}
        onPointerOut={() => onHover(false)}
        onClick={(e) => {
          e.stopPropagation()
          if (e.delta < 5) onSelect()
        }}
      >
        <sphereGeometry args={[Math.max(1.4, 0.34 / radius), 8, 6]} />
      </mesh>
      <Label className={`mark-label side-${side} ${labelled || active ? '' : 'is-hidden'} ${dimmed ? 'is-dim' : ''}`} title={label} detail={detail} rank={rank} />
    </group>
  )
}

interface SatellitesProps {
  model: UniverseModel
  layouts: Layouts
  layout: 'table' | 'constellation' | 'timeline' | 'flow'
  focus: number
  hover: Mark | null
  selection: Mark | null
  /** False while the landing or a panel needs a quiet scene. */
  labels: boolean
  onHover: (mark: Mark | null) => void
  onSelect: (mark: Mark) => void
}

const same = (a: Mark | null, b: Mark): boolean => JSON.stringify(a) === JSON.stringify(b)
const percent = (part: number, whole: number): string => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '')

/** Pages around each project, and the sources that feed them. */
export function Satellites({ model, layouts, layout, focus, hover, selection, labels, onHover, onSelect }: SatellitesProps) {
  const branches = useMemo(
    () =>
      model.systems.flatMap((system, s) => {
        const sum = system.branches.reduce((a, b) => a + b.value, 0)
        const max = Math.max(1, ...system.branches.map((b) => b.value))
        return system.branches.map((b, index) => ({
          mark: { kind: 'branch', system: s, index } satisfies Mark,
          places: placesOf(layouts, (l) => l.systems[s]?.branches[index]),
          radius: 0.07 + 0.12 * Math.sqrt(b.value / max),
          color: system.color,
          label: b.key,
          detail: b.missing ? 'no data' : percent(b.value, sum),
        }))
      }),
    [model, layouts],
  )
  const hubs = useMemo(() => {
    const max = Math.max(...model.hubs.map((h) => h.value), 1e-9)
    const connected = model.systems.filter((s) => s.flows.length > 0).length
    return model.hubs.map((h, index) => ({
      mark: { kind: 'hub', index } satisfies Mark,
      places: placesOf(layouts, (l) => l.hubs[index]),
      color: h.color ?? '#e9eefc',
      radius: 0.12 + 0.16 * Math.sqrt(h.value / max),
      label: h.key,
      detail: h.detail ? h.detail : connected > 1 ? `${Math.round((h.value / connected) * 100)}% avg.` : `${Math.round(h.value * 100)}%`,
      feeds: new Set(model.systems.flatMap((s, i) => (s.flows.some((f) => f.key === h.key) ? [i] : []))),
    }))
  }, [model, layouts])

  return (
    <>
      {branches.map((b) => (
        <CategoryNode
          key={`${b.mark.system}-${b.mark.index}`}
          {...b}
          shape="sphere"
          side={layout === 'constellation' ? 'below' : 'right'}
          inTimeline
          labelled={labels && (layout === 'flow' || (focus === b.mark.system && layout !== 'table'))}
          dimmed={focus >= 0 && focus !== b.mark.system}
          active={same(hover, b.mark) || same(selection, b.mark)}
          onHover={(over) => onHover(over ? b.mark : null)}
          onSelect={() => onSelect(b.mark)}
        />
      ))}
      {hubs.map((h) => (
        <CategoryNode
          key={h.label}
          {...h}
          rank={model.kind === 'entities' ? h.mark.index : undefined}
          shape="octahedron"
          side={layout !== 'constellation' ? 'left' : model.kind === 'entities' ? 'above' : 'below'}
          inTimeline={model.kind === 'entities'}
          labelled={labels && (layout === 'flow' || (layout === 'constellation' && focus < 0) || (layout === 'timeline' && model.kind === 'entities'))}
          dimmed={focus >= 0 && !h.feeds.has(focus)}
          active={same(hover, h.mark) || same(selection, h.mark)}
          onHover={(over) => onHover(over ? h.mark : null)}
          onSelect={() => onSelect(h.mark)}
        />
      ))}
    </>
  )
}
