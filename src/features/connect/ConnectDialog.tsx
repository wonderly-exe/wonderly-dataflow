import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { cancelConnect } from '../../state/connect'
import { useStore, type ConnectTab } from '../../state/useStore'
import { DropZone } from '../../ui/DropZone'
import { Segmented } from '../../ui/Segmented'
import { GitHubForm } from '../../ui/connect/GitHubForm'
import { PublicForm } from '../../ui/connect/PublicForm'
import { RestForm } from '../../ui/connect/RestForm'

const TABS: { value: ConnectTab; label: string }[] = [
  { value: 'github', label: 'GitHub' },
  { value: 'rest', label: 'REST API' },
  { value: 'public', label: 'Public data' },
  { value: 'file', label: 'File' },
]

/** One place to bring data in, over whatever is on screen. */
export function ConnectDialog() {
  const tab = useStore((s) => s.connectOpen)
  const set = useStore((s) => s.set)
  const [, navigate] = useLocation()
  const dialog = useRef<HTMLDialogElement>(null)
  const open = tab !== null

  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])

  const close = (): void => {
    cancelConnect()
    set({ connectOpen: null, failure: null })
  }
  const show = (): void => {
    set({ connectOpen: null, flat: useStore.getState().flat })
    navigate('/universe')
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="connect-title"
      onClose={() => open && close()}
      onClick={(e) => e.target === dialog.current && close()}
      className="mx-auto mt-[10vh] max-h-[82vh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl shadow-black/60 backdrop:bg-space/70"
    >
      {tab && (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="connect-title" className="text-xl font-semibold">Connect a source</h2>
            <button type="button" aria-label="Close" className="-m-2 grid size-10 place-items-center rounded-lg text-mute hover:bg-raised hover:text-ink" onClick={close}><X className="size-4" /></button>
          </div>
          <div className="mb-5 overflow-x-auto"><Segmented label="Kind of source" options={TABS} value={tab} onChange={(next) => set({ connectOpen: next, failure: null })} /></div>
          {tab === 'github' && <GitHubForm onDone={show} />}
          {tab === 'rest' && <RestForm onDone={show} />}
          {tab === 'public' && <PublicForm onDone={show} />}
          {tab === 'file' && <DropZone onDone={show} />}
        </div>
      )}
    </dialog>
  )
}
