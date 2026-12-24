import { useEffect, useMemo, useState } from 'react'
import { Router, useLocation } from 'wouter'
import { memoryLocation } from 'wouter/memory-location'
import { useHashLocation } from 'wouter/use-hash-location'
import { Explorer } from './features/explorer/Explorer'
import { Landing, SCENES } from './features/landing/Landing'
import { CommandPalette } from './features/navigation/CommandPalette'
import { NavBar } from './features/navigation/NavBar'
import { SourcesPage } from './features/sources/SourcesPage'
import { FlatView } from './features/universe/FlatView'
import { Hud } from './features/universe/Hud'
import { Tooltip } from './features/universe/Tooltip'
import { Workspace } from './features/workspace/Workspace'
import { useReducedMotion, useWide } from './lib/useMedia'
import { hasWebGL } from './lib/webgl'
import { useStore } from './state/useStore'
import { UniverseCanvas, type UniverseCanvasProps } from './universe/scene/UniverseCanvas'

/** Some hosts reserve the address hash (embedded previews). They keep the route in memory. */
const memory = memoryLocation({ path: '/' })
const locationHook = import.meta.env.VITE_ROUTER === 'memory' ? memory.hook : useHashLocation

export const App = () => (
  <Router hook={locationHook}>
    <Shell />
  </Router>
)

function Shell() {
  const [path, navigate] = useLocation()
  const [section, id] = path.split('/').filter(Boolean)
  const wide = useWide()
  const still = useReducedMotion()
  const [scene, setScene] = useState(0)
  const [resetKey, setResetKey] = useState(0)

  const systems = useStore((s) => s.universe.systems)
  const perspective = useStore((s) => s.perspective)
  const flat = useStore((s) => s.flat) || !hasWebGL
  const loadSaved = useStore((s) => s.loadSaved)
  const set = useStore((s) => s.set)

  useEffect(() => void loadSaved(), [loadSaved])
  useEffect(() => {
    // Leaving a place also leaves its hover and its date range. A selection stays, to come back to.
    set({ hover: null, range: null })
    document.body.style.cursor = ''
  }, [section, id, set])

  const landing = section === undefined
  const onUniverse = section === 'universe'
  const projectId = section === 'project' ? id : undefined
  const focus = projectId ? systems.findIndex((s) => s.id === projectId) : -1
  const open = (systemId: string): void => navigate(`/project/${systemId}`)

  const view = useMemo((): Omit<UniverseCanvasProps, 'running' | 'still' | 'resetKey' | 'onOpen'> => {
    if (landing) {
      const s = SCENES[scene]!
      return {
        layout: s.layout,
        focus: s.focus,
        framing: wide ? s.framing : { x: 0, y: 0.17, zoom: s.framing.zoom },
        interactive: false,
        labels: s.labels,
      }
    }
    if (projectId) {
      return { layout: perspective, focus, framing: wide ? { x: -0.3, y: 0, zoom: 1 } : { x: 0, y: 0, zoom: 1 }, interactive: true, labels: 'all' }
    }
    return { layout: perspective, focus: -1, framing: { x: wide && perspective !== 'constellation' ? 0.08 : 0, y: wide ? 0.035 : 0.03, zoom: perspective === 'constellation' ? 0.94 : 1 }, interactive: true, labels: wide ? 'all' : 'systems' }
  }, [landing, scene, wide, projectId, perspective, focus])

  const sceneVisible = landing || ((onUniverse || (projectId !== undefined && wide)) && !flat)

  return (
    <div className="relative h-full overflow-hidden">
      {hasWebGL && (
        <div className={`absolute inset-0 transition-opacity duration-500 ${sceneVisible ? '' : 'invisible opacity-0'}`}>
          <UniverseCanvas {...view} running={sceneVisible} still={still} resetKey={resetKey} onOpen={open} />
        </div>
      )}
      <NavBar section={section} solid={!sceneVisible} />
      <main className="pointer-events-none absolute inset-0">
        {landing && <Landing onScene={setScene} />}
        {(onUniverse || projectId) && flat && <FlatView onOpen={open} />}
        {onUniverse && <Hud flat={flat} onOpen={open} onReset={() => setResetKey((k) => k + 1)} />}
        {projectId && <Workspace key={projectId} system={systems[focus]} />}
        {section === 'explorer' && <Explorer datasetId={id} />}
        {section === 'sources' && <SourcesPage />}
      </main>
      <Tooltip />
      <CommandPalette />
    </div>
  )
}
