import { Fuel } from 'lucide-react'
import type { FuelEntry } from '@/types/domain'
import { formatINR, formatKm, formatKmpl, formatLitres, relativeDay } from '@/lib/format'
import { Badge } from '@/components/ui/feedback'
import { cn } from '@/lib/utils'

export function FuelEntryRow({
  entry,
  today,
  kmPerLitre,
  className,
}: {
  entry: FuelEntry
  today: string
  /** Confirmed mileage of the segment this entry closes, if any. */
  kmPerLitre?: number
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-3 px-4 py-3', className)}>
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
    </div>
  )
}
