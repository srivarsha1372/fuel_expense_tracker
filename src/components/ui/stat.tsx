import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A labelled figure. Used for KPI tiles across dashboard and analytics. */
export function Stat({
  label,
  value,
  sub,
  className,
  emphasis = false,
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  className?: string
  emphasis?: boolean
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <div className="text-[12px] font-medium text-muted-foreground">{label}</div>
      <div className={cn('mt-0.5 truncate font-semibold tracking-tight', emphasis ? 'text-[28px] leading-9' : 'text-lg')}>
        {value}
      </div>
      {sub && <div className="mt-0.5 text-[12px] text-muted-foreground">{sub}</div>}
    </div>
  )
}

export function StatTile(props: Parameters<typeof Stat>[0]) {
  return (
    <div className="rounded-lg border bg-card p-3.5">
      <Stat {...props} />
    </div>
  )
}
