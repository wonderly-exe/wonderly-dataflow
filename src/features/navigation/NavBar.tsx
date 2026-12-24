import { Search } from 'lucide-react'
import { Link } from 'wouter'
import { useStore } from '../../state/useStore'
import { Brand } from '../../ui/Brand'

const PLACES = [
  { path: '/universe', section: 'universe', label: 'Universe' },
  { path: '/explorer', section: 'explorer', label: 'Explorer' },
  { path: '/sources', section: 'sources', label: 'Sources' },
]

export function NavBar({ section, solid }: { section: string | undefined; solid: boolean }) {
  const set = useStore((s) => s.set)
  const current = section === 'project' ? 'universe' : section
  return (
    <header className={`absolute inset-x-0 top-0 z-30 flex h-16 items-center gap-2 px-4 sm:gap-6 sm:px-6 ${solid ? 'bg-space' : 'bg-linear-to-b from-space/85 to-transparent'}`}>
      <Link href="/" className="rounded-md" aria-label="Dataflow, home">
        <Brand />
      </Link>
      <nav aria-label="Main" className="ml-auto flex sm:ml-2">
        {PLACES.map((p) => (
          <Link
            key={p.path}
            href={p.path}
            aria-current={current === p.section ? 'page' : undefined}
            className="relative flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-soft transition-colors hover:text-ink aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-2 aria-[current=page]:after:bottom-1.5 aria-[current=page]:after:h-0.5 aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-signal sm:px-3 sm:aria-[current=page]:after:inset-x-3"
          >
            {p.label}
          </Link>
        ))}
      </nav>
      <button type="button" onClick={() => set({ paletteOpen: true })} className="btn px-2.5 sm:ml-auto sm:px-3" aria-label="Search and go to">
        <Search className="size-4" aria-hidden />
        <span className="hidden text-soft sm:inline">Go to…</span>
        <kbd className="hidden font-sans text-xs text-mute sm:inline">Ctrl K</kbd>
      </button>
    </header>
  )
}
