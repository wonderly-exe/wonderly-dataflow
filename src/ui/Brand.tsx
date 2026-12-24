export function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <circle cx="16" cy="16" r="4" fill="var(--color-ink)" />
        <circle cx="16" cy="16" r="11.5" fill="none" stroke="var(--color-signal)" strokeWidth="3.6" strokeDasharray="1.9 1.71" />
      </svg>
      <span className="hidden text-lg font-semibold tracking-tight min-[430px]:inline" style={{ fontStretch: '122%' }}>
        Dataflow
      </span>
    </span>
  )
}
