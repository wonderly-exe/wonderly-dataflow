import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, lazy, useEffect, useMemo } from 'react'
import { useStore, type Mark, type Quality } from '../../state/useStore'
import { computeLayouts, type LayoutName } from '../model/layouts'
import { buildPoints } from '../model/points'
import { CameraRig, type Framing } from './CameraRig'
import { Days } from './Days'
import { Rows } from './Rows'
import { Satellites } from './Satellites'
import { Streams } from './Streams'
import { SystemNode } from './SystemNode'
import { TimeAxis } from './TimeAxis'
import { createBackdrop } from './backdrop'
import { morph } from './morph'

const Effects = lazy(() => import('./Effects'))

const PIXEL_RATIO: Record<Quality, number> = { low: 0.8, balanced: 1.25, high: 2 }

export interface UniverseCanvasProps {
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

function MorphClock({ layout, still }: { layout: LayoutName; still: boolean }) {
  useEffect(() => {
    if (still) morph.jump(layout)
    else morph.go(layout)
  }, [layout, still])
  useFrame((_, delta) => morph.tick(delta))
  return null
}

export function UniverseCanvas(props: UniverseCanvasProps) {
  const { layout, focus, framing, interactive, labels, running, still, resetKey, onOpen } = props
  const model = useStore((s) => s.universe)
  const hover = useStore((s) => s.hover)
  const selection = useStore((s) => s.selection)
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
  const onSelect = (mark: Mark): void => set({ selection: mark })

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
      <MorphClock layout={layout} still={still} />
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
      <TimeAxis model={model} labelled={labels === 'all' && layout === 'timeline'} />
      {model.systems.map((system, i) => (
        <SystemNode
          key={system.id} index={i} system={system} layouts={layouts}
          dimmed={focus >= 0 && focus !== i}
          active={hover?.kind === 'system' && hover.system === i}
          labelled={labels !== 'none' && layout !== 'table' && (focus < 0 || layout === 'timeline')}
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
