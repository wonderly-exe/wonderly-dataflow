import { useEffect, useMemo, useState } from 'react'
import { Router, useLocation } from 'wouter'
import { memoryLocation } from 'wouter/memory-location'
import { useHashLocation } from 'wouter/use-hash-location'
import { ConnectDialog } from './features/connect/ConnectDialog'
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
import { sourceOfProject } from './state/connect'
import { DEMO_UNIVERSE, useStore } from './state/useStore'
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

  const universe = useStore((s) => s.universe)
  const { systems } = universe
  const selection = useStore((s) => s.selection)
  const activate = useStore((s) => s.activate)
  const projects = useStore((s) => s.projects)
  const perspective = useStore((s) => s.perspective)
  const flat = useStore((s) => s.flat) || !hasWebGL
  const set = useStore((s) => s.set)

  useEffect(() => {
    // Leaving a place also leaves its hover and its date range. A selection stays, to come back to.
    set({ hover: null, range: null })
    document.body.style.cursor = ''
  }, [section, id, set])

  const landing = section === undefined
  const onUniverse = section === 'universe'
  const projectId = section === 'project' ? id : undefined
  const entities = universe.kind === 'entities'
  // A small object is studied in the scene itself, so selecting it brings the camera closer.
  const focus = projectId ? (entities ? -1 : systems.findIndex((s) => s.id === projectId)) : entities && selection?.kind === 'system' ? selection.system : -1
  const open = (systemId: string): void => {
    if (entities) set({ selection: { kind: 'system', system: systems.findIndex((s) => s.id === systemId) } })
    else navigate(`/project/${systemId}`)
  }
  useEffect(() => {
    // A link to a project works whatever source is on screen.
    const home = projectId && sourceOfProject(projectId)
    if (home) activate(home)
  }, [projectId, projects, activate])

  const view = useMemo((): Omit<UniverseCanvasProps, 'running' | 'still' | 'resetKey' | 'onOpen'> => {
    if (landing) {
      const s = SCENES[scene]!
      return {
        model: DEMO_UNIVERSE,
        layout: s.layout,
        focus: s.focus,
        framing: wide ? s.framing : { x: 0, y: 0.17, zoom: s.framing.zoom },
        interactive: false,
        labels: s.labels,
      }
    }
    if (projectId) {
      return { model: universe, layout: perspective, focus, framing: wide ? { x: -0.3, y: 0, zoom: 1 } : { x: 0, y: 0, zoom: 1 }, interactive: true, labels: 'all' }
    }
    const close = focus >= 0 && entities
    return {
      model: universe,
      layout: perspective,
      focus,
      framing: {
        // Leaves room for the list on the left, and for the panel on the right once something is selected.
        x: !wide ? 0 : close ? -0.01 : entities ? (perspective === 'timeline' ? 0.15 : 0.11) : perspective !== 'constellation' ? 0.08 : 0,
        y: wide ? (entities && !close ? 0.02 : 0.035) : close ? 0.16 : entities ? -0.08 : 0.03,
        zoom: perspective === 'constellation' ? 0.94 : 1,
      },
      interactive: true,
      labels: wide ? 'all' : 'systems',
    }
  }, [landing, scene, wide, projectId, perspective, focus, universe, entities])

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
      <CommandPalette onOpen={open} />
      <ConnectDialog />
    </div>
  )
}
