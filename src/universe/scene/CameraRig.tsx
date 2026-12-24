import { CameraControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import type { LayoutName } from '../model/layouts'
import type { Layouts } from './blend'

/** Where the subject should sit on screen, as a share of the view: x to the right, y up. */
export interface Framing {
  x: number
  y: number
  zoom: number
  /** Replaces the standard pose of the layout. */
  pose?: Pose
}

export interface Pose {
  direction: [number, number, number]
  target: [number, number, number]
  /** Half of the width and height that must stay in view. */
  half: [number, number]
  /** Index of the system that `target` is measured from. */
  anchor?: number
}

const POSES: Record<LayoutName, Pose> = {
  table: { direction: [0.35, 0.5, 1], target: [0, 0, 0], half: [17, 8] },
  constellation: { direction: [0.12, 0.56, 1], target: [0, 0.6, 0], half: [18.5, 10.4] },
  timeline: { direction: [0, 0.8, 1], target: [0, 0, 1.4], half: [24, 12.5] },
  flow: { direction: [0.04, 0.07, 1], target: [0, -1.4, 0], half: [21, 13.4] },
}

/** Small objects gather in a round cluster, which fills a wide screen better from a little higher. */
const CLUSTER: Pose['direction'] = [0.1, 0.9, 1]
const TALL: Pose = { direction: [0.1, 1.9, 1], target: [0, 0, 0.5], half: [15.5, 17] }

interface CameraRigProps {
  layout: LayoutName
  layouts: Layouts
  focus: number
  framing: Framing
  interactive: boolean
  drift: boolean
  /** Changes to bring the camera back to its pose. */
  resetKey: number
}

const IDLE_SECONDS = 6

export function CameraRig({ layout, layouts, focus, framing, interactive, drift, resetKey }: CameraRigProps) {
  const controls = useRef<CameraControls>(null)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const raycaster = useThree((s) => s.raycaster)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  const lastTouch = useRef(0)
  const first = useRef(true)

  useEffect(() => {
    raycaster.layers.enable(1)
  }, [raycaster])

  useEffect(() => {
    const rig = controls.current
    if (!rig) return
    // A tall screen looks from above, where the ring of systems fills the height.
    const tall = aspect < 0.8 && layout === 'constellation'
    const pose = framing.pose ?? (tall ? TALL : POSES[layout])
    const system = focus >= 0 ? layouts[layout].systems[focus] : undefined
    const target = new Vector3(...pose.target)
    const own = framing.pose ? undefined : layouts[layout].half
    let [halfWidth, halfHeight] = own ?? pose.half
    if (own) target.set(0, 0, layout === 'timeline' ? 0.6 : 0)
    const anchor = pose.anchor === undefined ? undefined : layouts[layout].systems[pose.anchor]
    if (anchor) target.add(new Vector3(...anchor.center))
    if (system && layout === 'constellation') {
      target.set(...system.center)
      // A small object is shown with its neighbors. Close enough to read, far enough to know where it is.
      halfWidth = own ? Math.max(3.6, system.ring * 3) : system.ring * 1.35
      halfHeight = own ? Math.max(2.6, system.ring * 2.2) : system.ring * 1.1
    } else if (system && layout === 'timeline') {
      target.set(own ? system.center[0] : 0, 0.6, system.center[2] + (own ? 0 : 1))
      halfHeight = 6
      if (own) halfWidth = 9
    } else if (system) {
      target.y = system.center[1]
      halfHeight = 8
    }
    const tan = Math.tan(MathUtils.degToRad(camera.fov / 2))
    const room = 1 - Math.min(0.75, Math.abs(framing.x) * 2)
    const distance = Math.max(halfHeight / tan, halfWidth / (tan * aspect * room)) / framing.zoom
    const direction = own && layout === 'constellation' && !tall ? CLUSTER : pose.direction
    const position = new Vector3(...direction).normalize().multiplyScalar(distance).add(target)
    const height = 2 * tan * distance
    const animate = !first.current
    first.current = false
    void rig.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, animate)
    void rig.setFocalOffset(-framing.x * height * aspect, framing.y * height, 0, animate)
  }, [layout, layouts, focus, framing.x, framing.y, framing.zoom, framing.pose, aspect, camera, resetKey])

  const clock = useThree((s) => s.clock)
  useEffect(() => {
    // The scene holds still while someone is pointing at it. A moving target is hard to choose.
    const touch = (): void => void (lastTouch.current = clock.elapsedTime)
    addEventListener('pointermove', touch)
    return () => removeEventListener('pointermove', touch)
  }, [clock])

  useFrame((_, delta) => {
    // On a page with text the scene only sways, so it never turns into the words.
    if (drift && !interactive) {
      void controls.current?.rotate(Math.cos(clock.elapsedTime * 0.16) * Math.min(delta, 0.05) * 0.03, 0, false)
      return
    }
    const idle = clock.elapsedTime - lastTouch.current > IDLE_SECONDS
    if (drift && focus < 0 && idle && layout === 'constellation') void controls.current?.rotate(Math.min(delta, 0.05) * 0.035, 0, false)
  })
  return (
    <CameraControls
      ref={controls}
      enabled={interactive}
      smoothTime={0.75}
      draggingSmoothTime={0.12}
      minDistance={3}
      maxDistance={90}
      maxPolarAngle={Math.PI * 0.62}
      dollyToCursor
      onControl={() => (lastTouch.current = clock.elapsedTime)}
    />
  )
}
