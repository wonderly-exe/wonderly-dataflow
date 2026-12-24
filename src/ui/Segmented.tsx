interface Option<T extends string> {
  value: T
  label: string
}
interface SegmentedProps<T extends string> {
  label: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
}

export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-[11px] border border-line bg-space/95 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="min-h-9 rounded-[7px] px-3 text-sm font-medium text-soft transition-colors hover:text-ink aria-pressed:bg-line aria-pressed:text-ink"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
