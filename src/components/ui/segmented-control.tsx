import { cn } from '@/lib/utils'

interface Option<T extends string> {
  value: T
  label: string
}

/** Compact radio group styled like an iOS segmented control. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly Option<T>[]
  value: T
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex rounded-md bg-muted p-1', className)}>
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={cn(
              'h-9 flex-1 rounded-[calc(var(--radius)-0.4rem)] px-3 text-[13px] font-semibold transition-colors',
              selected ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
