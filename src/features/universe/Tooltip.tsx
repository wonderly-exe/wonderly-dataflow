import { useEffect, useRef } from 'react'
import { useStore } from '../../state/useStore'
import { describeMark } from './markInfo'

/** Follows the pointer without rendering React on every move. */
export function Tooltip() {
  const hover = useStore((s) => s.hover)
  const universe = useStore((s) => s.universe)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const move = (e: PointerEvent): void => {
      const element = box.current
      if (!element) return
      const x = Math.min(e.clientX + 18, innerWidth - element.offsetWidth - 12)
      const y = e.clientY + 18 + element.offsetHeight > innerHeight ? e.clientY - element.offsetHeight - 14 : e.clientY + 18
      element.style.transform = `translate3d(${x}px, ${y}px, 0)`
    }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])

  const selection = useStore((s) => s.selection)
  // The panel already shows a selected object, so repeating it would only cover something.
  const repeated = hover?.kind === 'system' && selection?.kind === 'system' && hover.system === selection.system
  const info = hover && !repeated ? describeMark(universe, hover) : null
  return (
    <div
      ref={box}
      role="status"
      className={`pointer-events-none fixed top-0 left-0 z-40 max-w-72 rounded-xl border border-line bg-raised px-3.5 py-2.5 text-sm shadow-xl shadow-black/50 transition-opacity duration-100 ${info ? 'opacity-100' : 'opacity-0'}`}
    >
      {info && (
        <>
          <p className="font-semibold">{info.title}</p>
          <p className="text-mute">{info.subtitle}</p>
          <p className="mt-1 text-base font-medium">{info.value ?? 'No data'}</p>
          {info.note && <p className="text-soft">{info.note}</p>}
          {info.system?.origin === 'demo' && <p className="mt-1 text-xs text-amber">Demo data</p>}
        </>
      )}
    </div>
  )
}
