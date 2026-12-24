import { useState, type FormEvent } from 'react'
import { connectDataset } from '../../state/connect'
import { useStore } from '../../state/useStore'
import { ConnectStatus } from './ConnectStatus'

export function RestForm({ onDone }: { onDone: (datasetId: string) => void }) {
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const busy = useStore((s) => s.connecting?.connector === 'rest')
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    const id = await connectDataset('rest', { url, name, path })
    if (id) onDone(id)
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-3">
      <label className="grid gap-1.5 text-sm font-medium">
        Address
        <input id="rest-url" type="url" className="field min-h-11 text-base font-normal" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/data.json" autoComplete="off" spellCheck={false} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          <span>Name <span className="font-normal text-mute">optional</span></span>
          <input id="rest-name" className="field font-normal" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          <span>Path to the records <span className="font-normal text-mute">optional</span></span>
          <input id="rest-path" className="field font-normal" value={path} onChange={(e) => setPath(e.target.value)} placeholder="data.items" autoComplete="off" spellCheck={false} />
        </label>
      </div>
      <button type="submit" className="btn btn-primary min-h-11 justify-self-start" disabled={busy}>Read the address</button>
      <ConnectStatus connector="rest" />
      <p className="border-t border-line pt-3 text-sm text-mute">
        Works with JSON and CSV that need no key. Do not paste a key: anything in a web page can be read by others, so addresses with one are refused.
      </p>
    </form>
  )
}
