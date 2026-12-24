import { useSnapshot, useStore } from '../../state/useStore'

/** Said in words, because an empty scene could also mean that something broke. */
export function EmptySource() {
  const snapshot = useSnapshot()
  const set = useStore((s) => s.set)
  return (
    <div className="panel pointer-events-auto p-4">
      <p className="text-soft">
        {snapshot ? `${snapshot.title} has no public ${snapshot.view.nouns.entity[1]}, so there is nothing to draw.` : 'You have not added any data yet. Connect a source or import a file, and it appears here.'}
      </p>
      <button type="button" className="btn btn-primary mt-3" onClick={() => set({ connectOpen: snapshot ? 'github' : 'file' })}>{snapshot ? 'Try another account' : 'Add data'}</button>
    </div>
  )
}
