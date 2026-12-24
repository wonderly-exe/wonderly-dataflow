import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector3, type Group } from 'three'

interface LabelProps {
  className: string
  title: string
  detail?: string
  position?: [number, number, number]
}

const world = new Vector3()

/**
 * Text that follows a place in the scene. One plain element per label, moved in the render loop:
 * React never renders it per frame, and text stays sharp at every distance.
 */
export function Label({ className, title, detail, position }: LabelProps) {
  const anchor = useRef<Group>(null)
  const host = useThree((s) => s.gl.domElement.parentElement)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)

  const parts = useMemo(() => {
    const element = document.createElement('div')
    const box = document.createElement('div')
    const strong = document.createElement('strong')
    const span = document.createElement('span')
    box.append(strong, span)
    element.append(box)
    element.className = 'scene-label'
    return { element, box, strong, span }
  }, [])

  useEffect(() => {
    host?.append(parts.element)
    return () => parts.element.remove()
  }, [host, parts])
  useEffect(() => {
    parts.box.className = className
    parts.strong.textContent = title
    parts.span.textContent = detail ?? ''
  }, [parts, className, title, detail])

  useFrame(() => {
    if (!anchor.current) return
    anchor.current.getWorldPosition(world).project(camera)
    const inside = world.z < 1 && Math.abs(world.x) < 1.15 && Math.abs(world.y) < 1.15
    // Hidden labels fade by CSS first. The wrapper hides them only once they leave the view.
    parts.element.style.visibility = inside ? 'visible' : 'hidden'
    if (inside) {
      const x = (world.x * 0.5 + 0.5) * size.width
      const y = (0.5 - world.y * 0.5) * size.height
      parts.element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    }
  })
  return <group ref={anchor} position={position} />
}
