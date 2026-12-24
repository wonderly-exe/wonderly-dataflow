import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector3, type Group } from 'three'

interface LabelProps {
  className: string
  title: string
  detail?: string
  position?: [number, number, number]
  /** When names would cover each other, the lowest number stays. Without one a name always stays. */
  rank?: number | undefined
}

const world = new Vector3()

interface Ranked {
  element: HTMLElement
  box: HTMLElement
  rank: number
}
const ranked = new Set<Ranked>()
const EVERY = 0.2
const GAP = 3

/** Hides the names that would cover a more important one, a few times a second. */
export function LabelRules() {
  const next = useRef(0)
  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current) return
    next.current = clock.elapsedTime + EVERY
    // All reads come before all writes, so the browser computes the layout once.
    const shown = [...ranked]
      .filter((l) => l.element.style.visibility !== 'hidden' && !l.box.classList.contains('is-hidden'))
      .sort((a, b) => a.rank - b.rank)
      .map((label) => ({ label, rect: label.box.getBoundingClientRect() }))
    const kept: DOMRect[] = []
    const crowded = shown.map(({ rect }) => {
      const covers = kept.some((k) => rect.left < k.right + GAP && rect.right > k.left - GAP && rect.top < k.bottom + GAP && rect.bottom > k.top - GAP)
      if (!covers) kept.push(rect)
      return covers
    })
    shown.forEach(({ label }, i) => label.element.classList.toggle('is-crowded', crowded[i]))
  })
  return null
}

/**
 * Text that follows a place in the scene. One plain element per label, moved in the render loop:
 * React never renders it per frame, and text stays sharp at every distance.
 */
export function Label({ className, title, detail, position, rank }: LabelProps) {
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

  useEffect(() => {
    if (rank === undefined) return
    const entry = { ...parts, rank }
    ranked.add(entry)
    return () => {
      ranked.delete(entry)
      parts.element.classList.remove('is-crowded')
    }
  }, [parts, rank])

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
