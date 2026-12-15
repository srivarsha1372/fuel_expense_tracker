import { Link } from 'react-router'
import { ChevronRight, Fuel } from 'lucide-react'
import type { FuelEntry } from '@/types/domain'
import { formatINR, formatKm, formatKmpl, formatLitres, relativeDay } from '@/lib/format'
import { Badge } from '@/components/ui/feedback'
import { cn } from '@/lib/utils'

export function FuelEntryRow({
  entry,
  today,
  kmPerLitre,
  to,
  className,
}: {
  entry: FuelEntry
  today: string
  /** Confirmed mileage of the segment this entry closes, if any. */
  kmPerLitre?: number
  /** When set, the row links to this path (e.g. the edit screen). */
  to?: string
  className?: string
}) {
  const content = (
    <>
      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
        <Fuel className="size-[18px]" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold">{formatLitres(entry.quantityLitres)}</span>
          {!entry.isFullTank && <Badge>Partial</Badge>}
          {entry.missedPreviousFill && <Badge tone="warning">Gap</Badge>}
        </div>
        <div className="truncate text-[13px] text-muted-foreground">
          {relativeDay(entry.date, today)} · {formatKm(entry.odometerKm)}
        </div>
      </div>
      <div className="text-right">
        <div className="tabular text-[15px] font-semibold">{formatINR(entry.totalAmount)}</div>
        <div className="tabular text-[12px] text-muted-foreground">
          {kmPerLitre ? <span className="font-medium text-success">{formatKmpl(kmPerLitre)}</span> : `₹${entry.pricePerLitre.toFixed(2)}/L`}
        </div>
      </div>
      {to && <ChevronRight className="-mr-1 size-4 shrink-0 text-muted-foreground" aria-hidden />}
    </>
  )
  const rowClass = cn('flex items-center gap-3 px-4 py-3', className)
  return to ? (
    <Link to={to} className={cn(rowClass, 'transition-colors active:bg-muted md:hover:bg-muted/60')}>
      {content}
    </Link>
  ) : (
    <div className={rowClass}>{content}</div>
  )
}
