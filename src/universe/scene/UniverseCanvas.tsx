import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, lazy, useEffect, useMemo, useRef } from 'react'
import { useStore, type Mark, type Quality } from '../../state/useStore'
import { computeLayouts, type LayoutName } from '../model/layouts'
import { buildPoints } from '../model/points'
import type { UniverseModel } from '../model/system'
import { CameraRig, type Framing } from './CameraRig'
import { Days } from './Days'
import { Rows } from './Rows'
import { Satellites } from './Satellites'
import { Spans } from './Spans'
import { Streams } from './Streams'
import { SystemNode } from './SystemNode'
import { TimeAxis } from './TimeAxis'
import { createBackdrop } from './backdrop'
import { morph } from './morph'

const Effects = lazy(() => import('./Effects'))

const PIXEL_RATIO: Record<Quality, number> = { low: 0.8, balanced: 1.25, high: 2 }

export interface UniverseCanvasProps {
  model: UniverseModel
  layout: LayoutName
  focus: number
  framing: Framing
  interactive: boolean
  labels: 'none' | 'systems' | 'all'
  running: boolean
  still: boolean
  resetKey: number
  onOpen: (systemId: string) => void
}

function MorphClock({ layout, still, source }: { layout: LayoutName; still: boolean; source: string }) {
  const shown = useRef(source)
  useEffect(() => {
    // Another source starts as its raw table, so the change of data is seen and not only its result.
    if (shown.current !== source) morph.jump('table')
    shown.current = source
    if (still) morph.jump(layout)
    else morph.go(layout)
  }, [layout, still, source])
  useFrame((_, delta) => morph.tick(delta))
  return null
}

export function UniverseCanvas(props: UniverseCanvasProps) {
  const { model, layout, focus, framing, interactive, labels, running, still, resetKey, onOpen } = props
  const live = useStore((s) => s.universe) === model
  const hovered = useStore((s) => s.hover)
  const selected = useStore((s) => s.selection)
  // Marks are positions in the open universe. The landing shows another one.
  const hover = live ? hovered : null
  const selection = live ? selected : null
  const range = useStore((s) => s.range)
  const quality = useStore((s) => s.quality)
  const set = useStore((s) => s.set)

  const layouts = useMemo(() => computeLayouts(model), [model])
  const points = useMemo(() => buildPoints(model, layouts), [model, layouts])

  const backdrop = useMemo(createBackdrop, [])
  useEffect(() => () => backdrop.dispose(), [backdrop])

  const onHover = (mark: Mark | null): void => {
    if (interactive || mark === null) set({ hover: mark })
    document.body.style.cursor = mark && interactive ? 'pointer' : ''
  }
  const entities = model.kind === 'entities'
  const onSelect = (mark: Mark): void => {
    // A bar of a small object leads to the object itself.
    set({ selection: entities && mark.kind === 'day' ? { kind: 'system', system: mark.system } : mark })
  }
  const named = (i: number): boolean => {
    if (labels === 'none' || layout === 'table') return false
    if (!entities) return focus < 0 || layout === 'timeline'
    const { entity } = model.systems[i]!
    if (focus === i || layout === 'flow') return true
    if (hover?.kind === 'hub') return entity!.hub === hover.index
    // A phone has room for the first few names only.
    return focus < 0 && (labels === 'all' ? entity!.prominent : i < 4)
  }

  return (
    <Canvas
      dpr={Math.min(window.devicePixelRatio, PIXEL_RATIO[quality])}
      frameloop={running ? 'always' : 'never'}
      camera={{ fov: 38, near: 0.1, far: 400, position: [12, 22, 40] }}
      gl={{ antialias: quality !== 'low', powerPreference: 'high-performance' }}
      flat
      onPointerMissed={() => set({ selection: null })}
      aria-hidden
    >
      <primitive attach="background" object={backdrop} />
      <MorphClock layout={layout} still={still} source={model.key} />
      <CameraRig
        layout={layout} layouts={layouts} focus={focus} framing={framing}
        interactive={interactive} drift={!still} resetKey={resetKey}
      />
      <Rows points={points} focus={focus} range={range} still={still} />
      <Days
        model={model} layouts={layouts} hover={hover} selection={selection}
        focus={focus} range={range} onHover={onHover} onSelect={onSelect}
      />
      <Streams model={model} layouts={layouts} layout="constellation" focus={focus} hover={hover} still={still} />
      <Streams model={model} layouts={layouts} layout="flow" focus={focus} hover={hover} still={still} />
      <TimeAxis model={model} layouts={layouts} labelled={labels === 'all' && layout === 'timeline'} />
      {entities && <Spans model={model} layouts={layouts} focus={focus} />}
      {model.systems.map((system, i) => (
        <SystemNode
          key={system.id} index={i} system={system} layouts={layouts}
          dimmed={focus >= 0 && focus !== i}
          active={hover?.kind === 'system' && hover.system === i}
          labelled={named(i)}
          beside={entities && layout === 'flow'}
          onHover={onHover} onOpen={() => onOpen(system.id)}
        />
      ))}
      <Satellites
        model={model} layouts={layouts} layout={layout} focus={focus} hover={hover} selection={selection}
        labels={labels === 'all'} onHover={onHover} onSelect={onSelect}
      />
      {quality === 'high' && (
        <Suspense fallback={null}>
          <Effects />
        </Suspense>
      )}
      <PerformanceMonitor
        flipflops={2}
        bounds={() => [38, 58]}
        onDecline={() => {
          const { quality: now, qualityLocked } = useStore.getState()
          if (now !== 'low' && !qualityLocked) set({ quality: now === 'high' ? 'balanced' : 'low' })
        }}
      />
    </Canvas>
  )
}
