import { useMemo } from 'react'
import { Link } from 'react-router'
import { ArrowDownRight, ArrowUpRight, ChevronRight, Gauge, Fuel } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback'
import { Stat, StatTile } from '@/components/ui/stat'
import { buttonVariants } from '@/components/ui/button'
import { useBikeData } from '@/hooks/use-bike-data'
import { periodCost, reminderStatus, roundMoney } from '@/lib/calculations'
import { addDays, addMonths, monthKey, todayISO } from '@/lib/date'
import { formatINR, formatINRWhole, formatKm, formatKmpl, formatLitres, formatMonth } from '@/lib/format'
import { FuelEntryRow } from '@/features/fuel/components/fuel-entry-row'
import { MileageBadge } from '@/features/fuel/components/mileage-badge'
import { ExpenseRow } from '@/features/expenses/components/expense-row'
import { ReminderRow } from '@/features/garage/components/reminder-row'

export default function DashboardPage() {
  const data = useBikeData()
  const { motorcycle, fuel, expenses, reminders, mileage, currentOdometerKm, latestFill, isLoading, error, refetch } = data
  const today = todayISO()

  const month = useMemo(() => {
    const thisKey = monthKey(today)
    const lastKey = monthKey(addMonths(today, -1))
    // Compare month-to-date with the same days of last month, not the whole month.
    const dayOfMonth = today.slice(8, 10)
    const sum = (key: string, uptoDay = '31') => {
      const match = (d: string) => monthKey(d) === key && d.slice(8, 10) <= uptoDay
      const f = fuel.filter((x) => match(x.date))
      const e = expenses.filter((x) => match(x.date))
      const fuelSpend = roundMoney(f.reduce((s, x) => s + x.totalAmount, 0))
      const other = roundMoney(e.reduce((s, x) => s + x.amount, 0))
      return { fuelSpend, other, total: roundMoney(fuelSpend + other), litres: f.reduce((s, x) => s + x.quantityLitres, 0) }
    }
    return { key: thisKey, current: sum(thisKey), previous: sum(lastKey, dayOfMonth) }
  }, [fuel, expenses, today])

  const cost90 = useMemo(() => periodCost(fuel, expenses, addDays(today, -90), today), [fuel, expenses, today])
  const distance30 = useMemo(() => periodCost(fuel, [], addDays(today, -30), today).distanceKm, [fuel, today])

  const upcoming = useMemo(
    () =>
      reminders
        .map((r) => ({ reminder: r, status: reminderStatus(r, currentOdometerKm, today) }))
        .sort((a, b) => b.status.progress - a.status.progress)
        .slice(0, 2),
    [reminders, currentOdometerKm, today],
  )

  const segmentByEnd = useMemo(() => new Map(mileage.segments.map((s) => [s.endEntryId, s.kmPerLitre])), [mileage.segments])

  if (error) return <><PageHeader title="Overview" /><ErrorState message={error.message} onRetry={refetch} /></>
  if (isLoading || !motorcycle) return <DashboardSkeleton />

  if (fuel.length === 0 && expenses.length === 0) {
    return (
      <>
        <PageHeader title="Overview" />
        <Card>
          <EmptyState
            icon={Fuel}
            title={`Start tracking your ${motorcycle.name}`}
            description="Add your first fill-up. Fill to a full tank for accurate mileage."
            action={<Link to="/fuel/new" className={buttonVariants()}>Add fuel</Link>}
          />
        </Card>
      </>
    )
  }

  const delta = month.previous.total > 0 ? (month.current.total - month.previous.total) / month.previous.total : null
  const fuelShare = month.current.total > 0 ? month.current.fuelSpend / month.current.total : 0

  return (
    <>
      <PageHeader title="Overview" />
      <div className="space-y-4">
        {/* Hero: this month's spend */}
        <Card className="p-4">
          <div className="flex items-start justify-between gap-3">
            <Stat
              emphasis
              label={`Spent in ${formatMonth(month.key, 'long')}`}
              value={formatINRWhole(month.current.total)}
            />
            {delta !== null && (
              <span
                className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-muted px-2 py-1 text-[12px] font-semibold text-muted-foreground"
                title="Compared with the same days last month"
              >
                {delta >= 0 ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}
                {Math.abs(Math.round(delta * 100))}% vs {formatMonth(addMonths(today, -1))} 1–{Number(today.slice(8, 10))}
              </span>
            )}
          </div>
          {month.current.total > 0 && (
            <>
              <div className="mt-4 flex h-2.5 gap-[2px] overflow-hidden rounded-full" aria-hidden>
                {fuelShare > 0 && <div className="rounded-full bg-chart-1" style={{ width: `${fuelShare * 100}%` }} />}
                {fuelShare < 1 && <div className="flex-1 rounded-full bg-chart-2" />}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-[13px]">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-chart-1" aria-hidden />
                  <dt className="text-muted-foreground">Fuel</dt>
                  <dd className="tabular ml-auto font-semibold">{formatINR(month.current.fuelSpend)}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-chart-2" aria-hidden />
                  <dt className="text-muted-foreground">Other</dt>
                  <dd className="tabular ml-auto font-semibold">{formatINR(month.current.other)}</dd>
                </div>
              </dl>
            </>
          )}
        </Card>

        {/* Mileage + cost per km */}
        <div className="grid grid-cols-2 gap-3">
          <Link to="/fuel" className="rounded-lg border bg-card p-3.5 active:opacity-80">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
              <Gauge className="size-3.5" aria-hidden /> Mileage
            </div>
            <div className="mt-0.5 text-[22px] font-semibold tracking-tight">
              {mileage.status === 'insufficient' ? '—' : formatKmpl(mileage.kmPerLitre)}
            </div>
            <div className="mt-1"><MileageBadge status={mileage.status} /></div>
            {mileage.status === 'confirmed' && (
              <div className="mt-1.5 text-[12px] text-muted-foreground">Last tank {formatKmpl(mileage.latestKmPerLitre)}</div>
            )}
            {mileage.status !== 'confirmed' && <div className="mt-1.5 text-[12px] text-muted-foreground">{mileage.reason}</div>}
          </Link>
          <div className="rounded-lg border bg-card p-3.5">
            <div className="text-[12px] font-medium text-muted-foreground">Cost per km</div>
            <div className="mt-0.5 text-[22px] font-semibold tracking-tight">
              {cost90.costPerKm !== null ? `₹${cost90.costPerKm.toFixed(2)}` : '—'}
            </div>
            <div className="mt-1 text-[12px] text-muted-foreground">
              {cost90.fuelCostPerKm !== null ? `Fuel only ₹${cost90.fuelCostPerKm.toFixed(2)}` : 'Not enough distance yet'}
            </div>
            <div className="mt-1.5 text-[12px] text-muted-foreground">Last 90 days</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <StatTile label="Odometer" value={formatKm(currentOdometerKm)} />
          <StatTile label="Ridden, 30d" value={formatKm(distance30)} />
          <StatTile label="Fuel price" value={latestFill ? `₹${latestFill.pricePerLitre.toFixed(2)}` : '—'} sub={latestFill ? 'per litre' : undefined} />
        </div>

        {upcoming.length > 0 && (
          <Card>
            <CardHeader title="Maintenance" action={<SeeAll to="/garage" />} />
            <div className="divide-y">
              {upcoming.map(({ reminder, status }) => (
                <ReminderRow key={reminder.id} reminder={reminder} status={status} />
              ))}
            </div>
          </Card>
        )}

        <Card className="overflow-hidden">
          <CardHeader title="Recent fill-ups" description={month.current.litres > 0 ? `${formatLitres(month.current.litres)} this month` : undefined} action={<SeeAll to="/fuel" />} />
          <div className="mt-1 divide-y">
            {fuel.slice(0, 3).map((f) => (
              <FuelEntryRow key={f.id} entry={f} today={today} kmPerLitre={segmentByEnd.get(f.id)} to={`/fuel/${f.id}/edit`} />
            ))}
            {fuel.length === 0 && <p className="px-4 pb-4 text-sm text-muted-foreground">No fill-ups yet.</p>}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Recent expenses" action={<SeeAll to="/expenses" />} />
          <div className="mt-1 divide-y">
            {expenses.slice(0, 3).map((e) => (
              <ExpenseRow key={e.id} expense={e} today={today} />
            ))}
            {expenses.length === 0 && <p className="px-4 pb-4 text-sm text-muted-foreground">No expenses yet.</p>}
          </div>
        </Card>
      </div>
    </>
  )
}

function SeeAll({ to }: { to: string }) {
  return (
    <Link to={to} className="-mr-1 flex h-8 items-center gap-0.5 rounded-md px-1 text-[13px] font-semibold text-primary">
      See all <ChevronRight className="size-4" aria-hidden />
    </Link>
  )
}

function DashboardSkeleton() {
  return (
    <>
      <PageHeader title="Overview" />
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-20" />
        <Skeleton className="h-56" />
      </div>
    </>
  )
}
