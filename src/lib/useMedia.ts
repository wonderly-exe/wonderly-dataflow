import { useSyncExternalStore } from 'react'

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => matchMedia(query).matches,
  )
}

export const useWide = (): boolean => useMedia('(min-width: 900px)')
export const useReducedMotion = (): boolean => useMedia('(prefers-reduced-motion: reduce)')
