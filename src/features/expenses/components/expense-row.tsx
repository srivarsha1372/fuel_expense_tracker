import type { Expense } from '@/types/domain'
import { formatINR, relativeDay } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CATEGORY_META } from '../categories'

export function ExpenseRow({ expense, today, className }: { expense: Expense; today: string; className?: string }) {
  const meta = CATEGORY_META[expense.category]
  const Icon = meta.icon
  return (
    <div className={cn('flex items-center gap-3 px-4 py-3', className)}>
      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-foreground">
        <Icon className="size-[18px]" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold">{expense.title}</div>
        <div className="truncate text-[13px] text-muted-foreground">
          {relativeDay(expense.date, today)} · {meta.label}
          {expense.vendor ? ` · ${expense.vendor}` : ''}
        </div>
      </div>
      <div className="tabular text-[15px] font-semibold">{formatINR(expense.amount)}</div>
    </div>
  )
}
