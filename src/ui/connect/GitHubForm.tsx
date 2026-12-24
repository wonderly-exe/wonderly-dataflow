import { useState, type FormEvent } from 'react'
import { formatMoment } from '../../data/format'
import { connectWorld } from '../../state/connect'
import { useStore } from '../../state/useStore'
import { ConnectStatus } from './ConnectStatus'

const EXAMPLES = ['torvalds', 'gaearon', 'mrdoob']

export function GitHubForm({ onDone }: { onDone: () => void }) {
  const [login, setLogin] = useState('')
  const busy = useStore((s) => s.connecting?.connector === 'github')
  const rate = useStore((s) => s.rate)
  const open = async (name: string): Promise<void> => {
    if (await connectWorld('github', name)) onDone()
  }
  const submit = (e: FormEvent): void => {
    e.preventDefault()
    void open(login)
  }
  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="github-login" className="text-sm font-medium">GitHub username</label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="github-login" className="field min-h-11 flex-1 text-base" value={login} onChange={(e) => setLogin(e.target.value)}
          placeholder="username" autoComplete="off" autoCapitalize="none" spellCheck={false}
        />
        <button type="submit" className="btn btn-primary min-h-11" disabled={busy}>Explore</button>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-1 text-sm text-mute">
        Or try
        {EXAMPLES.map((name) => (
          <button key={name} type="button" disabled={busy} className="min-h-8 rounded px-1.5 text-ink underline decoration-mute underline-offset-4 hover:decoration-ink" onClick={() => { setLogin(name); void open(name) }}>
            {name}
          </button>
        ))}
      </p>
      <ConnectStatus connector="github" />
      <p className="mt-3 border-t border-line pt-3 text-sm text-mute">
        Reads public data only, and needs no token.{' '}
        {rate && rate.resetAt > Date.now()
          ? `${rate.remaining} of ${rate.limit} requests are left until ${formatMoment(rate.resetAt)}.`
          : 'GitHub allows 60 requests an hour without one.'}
      </p>
    </form>
  )
}
