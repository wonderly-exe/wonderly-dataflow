import { FileUp } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { ACCEPTED, fileSource } from '../data/sources/file'
import { useStore } from '../state/useStore'

/** One importer for the whole app: progress, failure and success are handled the same everywhere. */
export function useImport(onDone: (id: string) => void) {
  const addDataset = useStore((s) => s.addDataset)
  const [stage, setStage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = async (file: File | undefined): Promise<void> => {
    if (!file) return
    setError(null)
    try {
      const dataset = await fileSource.load(file, setStage)
      addDataset(dataset)
      onDone(dataset.id)
    } catch (e) {
      setError(`${file.name}: ${e instanceof Error ? e.message : 'the file could not be read.'}`)
    } finally {
      setStage(null)
    }
  }
  return { run, stage, error }
}

export function DropZone({ onDone, compact = false }: { onDone: (id: string) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const { run, stage, error } = useImport(onDone)
  const drop = (e: DragEvent): void => {
    e.preventDefault()
    setOver(false)
    void run(e.dataTransfer.files[0])
  }
  return (
    <div>
      <button
        type="button"
        disabled={stage !== null}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex w-full items-center gap-3 rounded-xl border border-dashed text-left transition-colors ${
          over ? 'border-signal bg-signal/10' : 'border-[#3b4a75] bg-surface/60 hover:border-mute'
        } ${compact ? 'p-3' : 'p-5'}`}
      >
        <FileUp className="size-5 shrink-0 text-signal" aria-hidden />
        <span>
          <span className="block font-medium">{stage ? `${stage}…` : 'Import a CSV or JSON file'}</span>
          <span className="block text-sm text-mute">Drop it here or choose it. It stays in this browser.</span>
        </span>
      </button>
      <input
        ref={input}
        id="file-input"
        type="file"
        accept={ACCEPTED}
        className="sr-only"
        tabIndex={-1}
        aria-label="Import a CSV or JSON file"
        onChange={(e) => {
          void run(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {error && <p role="alert" className="mt-2 text-sm text-alert">{error}</p>}
    </div>
  )
}
