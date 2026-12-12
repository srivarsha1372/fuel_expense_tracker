import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ReceiptIndianRupee } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback'
import { Stat } from '@/components/ui/stat'
import { useBikeData } from '@/hooks/use-bike-data'
import { roundMoney } from '@/lib/calculations'
import { addMonths, monthKey, todayISO } from '@/lib/date'
import { formatINR, formatINRWhole, formatMonth } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Expense, ExpenseCategory } from '@/types/domain'
import { CATEGORY_META } from './categories'
import { ExpenseRow } from './components/expense-row'

export default function ExpensesPage() {
  const { expenses, isLoading, error, refetch } = useBikeData()
  const [filter, setFilter] = useState<ExpenseCategory | 'all'>('all')
  const today = todayISO()

  const usedCategories = useMemo(
    () => (Object.keys(CATEGORY_META) as ExpenseCategory[]).filter((c) => expenses.some((e) => e.category === c)),
    [expenses],
  )
  const visible = useMemo(
    () => (filter === 'all' ? expenses : expenses.filter((e) => e.category === filter)),
    [expenses, filter],
  )
  const groups = useMemo(() => {
    const map = new Map<string, Expense[]>()
    for (const e of visible) map.set(monthKey(e.date), [...(map.get(monthKey(e.date)) ?? []), e])
    return [...map.entries()]
  }, [visible])

  const thisMonth = monthKey(today)
  const lastMonth = monthKey(addMonths(today, -1))
  const sumFor = (m: string) => roundMoney(expenses.filter((e) => monthKey(e.date) === m).reduce((s, e) => s + e.amount, 0))
  const yearSpend = roundMoney(
    expenses.filter((e) => e.date >= addMonths(today, -12)).reduce((s, e) => s + e.amount, 0),
  )

  return (
    <>
      <PageHeader title="Expenses" subtitle="Service, parts, insurance and everything else" />
      {error ? (
        <ErrorState message={error.message} onRetry={refetch} />
      ) : isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-10" />
          <Skeleton className="h-80" />
        </div>
      ) : expenses.length === 0 ? (
        <Card>
          <EmptyState
            icon={ReceiptIndianRupee}
            title="No expenses yet"
            description="Track servicing, repairs, insurance and more to see your true cost per km."
            action={
              <Link to="/expenses/new" className={buttonVariants()}>
                Add expense
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardContent className="grid grid-cols-3 gap-3">
              <Stat label="This month" value={formatINRWhole(sumFor(thisMonth))} />
              <Stat label={formatMonth(lastMonth, 'long')} value={formatINRWhole(sumFor(lastMonth))} />
              <Stat label="Last 12 months" value={formatINRWhole(yearSpend)} />
            </CardContent>
          </Card>

          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0" role="toolbar" aria-label="Filter by category">
            <div className="flex w-max gap-2">
              {(['all', ...usedCategories] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={filter === c}
                  onClick={() => setFilter(c)}
                  className={cn(
                    'h-9 rounded-full border px-3.5 text-[13px] font-semibold',
                    filter === c ? 'border-foreground bg-foreground text-background' : 'bg-card text-muted-foreground',
                  )}
                >
                  {c === 'all' ? 'All' : CATEGORY_META[c].label}
                </button>
              ))}
            </div>
          </div>

          {groups.map(([month, items]) => (
            <section key={month} aria-labelledby={`e-${month}`}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 id={`e-${month}`} className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {formatMonth(month, 'long')} {month.slice(0, 4)}
                </h2>
                <span className="tabular text-[13px] text-muted-foreground">
                  {formatINR(roundMoney(items.reduce((s, e) => s + e.amount, 0)))}
                </span>
              </div>
              <Card className="divide-y overflow-hidden">
                {items.map((e) => (
                  <ExpenseRow key={e.id} expense={e} today={today} />
                ))}
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  )
}
