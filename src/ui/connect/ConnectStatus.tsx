import { LoaderCircle } from 'lucide-react'
import { formatMoment } from '../../data/format'
import { cancelConnect } from '../../state/connect'
import { useStore } from '../../state/useStore'

/** Progress and failure of one connector, shown beside its form. */
export function ConnectStatus({ connector }: { connector: string }) {
  const connecting = useStore((s) => s.connecting)
  const failure = useStore((s) => s.failure)
  if (connecting?.connector === connector) {
    return (
      <p role="status" className="mt-3 flex min-h-10 items-center gap-2.5 text-sm">
        <LoaderCircle className="size-4 animate-spin text-signal" aria-hidden />
        {connecting.stage}…
        <button type="button" className="btn ml-auto" onClick={cancelConnect}>Cancel</button>
      </p>
    )
  }
  if (failure?.connector !== connector) return null
  return (
    <div role="alert" className="mt-3 text-sm">
      <p className="text-alert">{failure.message}</p>
      {failure.kind === 'rate-limit' && (
        <p className="mt-1 text-soft">
          {failure.retryAt ? `It opens again at ${formatMoment(failure.retryAt)}.` : 'Wait a few minutes and try again.'} Sources you already opened still work from their saved copy.
        </p>
      )}
    </div>
  )
}
