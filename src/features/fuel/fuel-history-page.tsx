import { useMemo } from 'react'
import { Link } from 'react-router'
import { Fuel } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback'
import { Stat } from '@/components/ui/stat'
import { buttonVariants } from '@/components/ui/button'
import { useBikeData } from '@/hooks/use-bike-data'
import { todayISO } from '@/lib/date'
import { formatINR, formatKmpl, formatLitres, formatMonth } from '@/lib/format'
import { roundMoney } from '@/lib/calculations'
import type { FuelEntry } from '@/types/domain'
import { FuelEntryRow } from './components/fuel-entry-row'
import { MileageBadge } from './components/mileage-badge'

export default function FuelHistoryPage() {
  const { fuel, mileage, isLoading, error, refetch } = useBikeData()
  const today = todayISO()

  const segmentByEnd = useMemo(
    () => new Map(mileage.segments.map((s) => [s.endEntryId, s.kmPerLitre])),
    [mileage.segments],
  )

  const groups = useMemo(() => {
    const map = new Map<string, FuelEntry[]>()
    for (const f of fuel) {
      const key = f.date.slice(0, 7)
      map.set(key, [...(map.get(key) ?? []), f])
    }
    return [...map.entries()]
  }, [fuel])

  const totals = useMemo(() => {
    const litres = fuel.reduce((s, f) => s + f.quantityLitres, 0)
    const spend = fuel.reduce((s, f) => s + f.totalAmount, 0)
    return { litres, spend, avgPrice: litres ? roundMoney(spend / litres) : 0 }
  }, [fuel])

  return (
    <>
      <PageHeader title="Fuel" subtitle="Every fill-up, newest first" />
      {error ? (
        <ErrorState message={error.message} onRetry={refetch} />
      ) : isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-96" />
        </div>
      ) : fuel.length === 0 ? (
        <Card>
          <EmptyState
            icon={Fuel}
            title="No fill-ups yet"
            description="Log your first fill-up. Mileage appears after two full-tank fill-ups."
            action={
              <Link to="/fuel/new" className={buttonVariants()}>
                Add fuel
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          <Card>
            <CardContent className="grid grid-cols-3 gap-3">
              <Stat
                label="Avg mileage"
                value={mileage.status === 'insufficient' ? '—' : formatKmpl(mileage.kmPerLitre)}
                sub={<MileageBadge status={mileage.status} />}
              />
              <Stat label="Fuel bought" value={formatLitres(totals.litres)} sub={`${fuel.length} fill-ups`} />
              <Stat label="Avg price" value={`₹${totals.avgPrice.toFixed(2)}`} sub="per litre" />
            </CardContent>
          </Card>

          {groups.map(([month, entries]) => (
            <section key={month} aria-labelledby={`m-${month}`}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 id={`m-${month}`} className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {formatMonth(month, 'long')} {month.slice(0, 4)}
                </h2>
                <span className="tabular text-[13px] text-muted-foreground">
                  {formatINR(roundMoney(entries.reduce((s, e) => s + e.totalAmount, 0)))}
                </span>
              </div>
              <Card className="divide-y overflow-hidden">
                {entries.map((e) => (
                  <FuelEntryRow key={e.id} entry={e} today={today} kmPerLitre={segmentByEnd.get(e.id)} to={`/fuel/${e.id}/edit`} />
                ))}
              </Card>
            </section>
          ))}
          <p className="px-1 text-center text-[12px] text-muted-foreground">
            Green figures are confirmed full-tank-to-full-tank mileage. Tap a fill-up to edit or delete it.
          </p>
        </div>
      )}
    </>
  )
}
