import { useMemo, useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { StatTile } from '@/components/ui/stat'
import { ChartTooltip, axisTick } from '@/components/charts/chart-tooltip'
import { MileageBadge } from '@/features/fuel/components/mileage-badge'
import { CATEGORY_META } from '@/features/expenses/categories'
import { useBikeData } from '@/hooks/use-bike-data'
import {
  inPeriod,
  mileageTrend,
  monthlySpend,
  periodCost,
  priceTrend,
  spendByCategory,
  summariseMileage,
} from '@/lib/calculations'
import { addMonths, todayISO } from '@/lib/date'
import { formatINR, formatINRCompact, formatINRWhole, formatKm, formatKmpl, formatLitres, formatMonth, formatShortDate } from '@/lib/format'

type Period = '3' | '6' | '12'
const PERIODS = [
  { value: '3', label: '3M' },
  { value: '6', label: '6M' },
  { value: '12', label: '1Y' },
] as const

export default function AnalyticsPage() {
  const { fuel, expenses, isLoading, error, refetch } = useBikeData()
  const [period, setPeriod] = useState<Period>('6')
  const today = todayISO()
  const months = Number(period)
  const from = `${addMonths(today, -(months - 1)).slice(0, 7)}-01`

  const a = useMemo(() => {
    const f = inPeriod(fuel, from, today)
    const e = inPeriod(expenses, from, today)
    return {
      cost: periodCost(fuel, expenses, from, today),
      mileage: summariseMileage(f),
      monthly: monthlySpend(f, e, today, months),
      mileageSeries: mileageTrend(f),
      prices: priceTrend(f),
      categories: spendByCategory(e),
      litres: f.reduce((s, x) => s + x.quantityLitres, 0),
      fills: f.length,
    }
  }, [fuel, expenses, from, today, months])

  const maxCategory = a.categories[0]?.amount ?? 0

  return (
    <>
      <PageHeader title="Analytics" />
      <SegmentedControl label="Time period" options={PERIODS} value={period} onChange={setPeriod} className="mb-4" />

      {error ? (
        <ErrorState message={error.message} onRetry={refetch} />
      ) : isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-72" />
          <Skeleton className="h-60" />
        </div>
      ) : a.fills === 0 && a.categories.length === 0 ? (
        <Card>
          <EmptyState icon={BarChart3} title="Nothing to analyse yet" description="Log fill-ups and expenses to see trends for this period." />
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <StatTile label="Total spend" value={formatINRWhole(a.cost.totalSpend)} sub={`Fuel ${formatINRWhole(a.cost.fuelSpend)}`} />
            <StatTile
              label="Cost per km"
              value={a.cost.costPerKm !== null ? `₹${a.cost.costPerKm.toFixed(2)}` : '—'}
              sub={a.cost.fuelCostPerKm !== null ? `Fuel ₹${a.cost.fuelCostPerKm.toFixed(2)}/km` : undefined}
            />
            <StatTile label="Distance" value={formatKm(a.cost.distanceKm)} sub={`${a.fills} fill-ups`} />
            <StatTile
              label="Avg mileage"
              value={a.mileage.status === 'insufficient' ? '—' : formatKmpl(a.mileage.kmPerLitre)}
              sub={<MileageBadge status={a.mileage.status} />}
            />
          </div>

          {/* Monthly spend: stacked fuel vs other */}
          <Card>
            <CardHeader title="Monthly spend" description={`${formatLitres(a.litres)} of fuel in this period`} />
            <div className="flex gap-4 px-4 pt-3 text-[12px] text-muted-foreground" aria-hidden>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-chart-1" />Fuel</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-chart-2" />Other expenses</span>
            </div>
            <div className="h-56 px-1 pb-2 pt-2" role="img" aria-label="Stacked bar chart of monthly fuel and other spend">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={a.monthly} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="month" tickFormatter={(m: string) => formatMonth(m)} tick={axisTick} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={(v: number) => formatINRCompact(v)} tick={axisTick} tickLine={false} axisLine={false} width={52} />
                  <Tooltip
                    cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
                    content={<ChartTooltip valueFormatter={formatINRWhole} labelFormatter={(m) => `${formatMonth(m, 'long')} ${m.slice(0, 4)}`} showTotal />}
                  />
                  <Bar dataKey="fuel" name="Fuel" stackId="s" fill="var(--chart-1)" stroke="var(--card)" strokeWidth={1} />
                  <Bar dataKey="other" name="Other" stackId="s" fill="var(--chart-2)" stroke="var(--card)" strokeWidth={1} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <details className="border-t px-4 py-3 text-[13px]">
              <summary className="cursor-pointer font-medium text-primary">View as table</summary>
              <table className="tabular mt-2 w-full">
                <thead className="text-left text-muted-foreground">
                  <tr><th className="py-1 font-medium">Month</th><th className="text-right font-medium">Fuel</th><th className="text-right font-medium">Other</th><th className="text-right font-medium">Total</th></tr>
                </thead>
                <tbody>
                  {a.monthly.map((r) => (
                    <tr key={r.month} className="border-t">
                      <td className="py-1.5">{formatMonth(r.month)} {r.month.slice(2, 4)}</td>
                      <td className="text-right">{formatINRWhole(r.fuel)}</td>
                      <td className="text-right">{formatINRWhole(r.other)}</td>
                      <td className="text-right font-semibold">{formatINRWhole(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </Card>

          {/* Mileage trend */}
          <Card>
            <CardHeader
              title="Mileage per tank"
              description={a.mileage.status === 'confirmed' ? `Full tank to full tank · dashed line = average ${formatKmpl(a.mileage.kmPerLitre)}` : 'Full tank to full tank'}
              action={<MileageBadge status={a.mileage.status} />}
            />
            {a.mileageSeries.length >= 2 ? (
              <div className="h-48 px-1 pb-3 pt-3" role="img" aria-label="Line chart of mileage per full tank">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={a.mileageSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="date" tickFormatter={formatShortDate} tick={axisTick} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis domain={['dataMin - 2', 'dataMax + 2']} tickFormatter={(v: number) => v.toFixed(0)} tick={axisTick} tickLine={false} axisLine={false} width={32} />
                    {a.mileage.status === 'confirmed' && (
                      <ReferenceLine y={a.mileage.kmPerLitre} stroke="var(--chart-axis)" strokeDasharray="4 4" />
                    )}
                    <Tooltip
                      cursor={{ stroke: 'var(--chart-axis)', strokeWidth: 1 }}
                      content={<ChartTooltip valueFormatter={formatKmpl} labelFormatter={(d) => formatShortDate(d)} />}
                    />
                    <Line type="monotone" dataKey="kmPerLitre" name="Mileage" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3, fill: 'var(--chart-1)', stroke: 'var(--card)', strokeWidth: 2 }} activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="px-4 pb-4 pt-2 text-sm text-muted-foreground">
                {a.mileage.status === 'insufficient' ? a.mileage.reason : 'Need at least two confirmed tanks in this period to show a trend.'}
              </p>
            )}
          </Card>

          {/* Fuel price */}
          {a.prices.length >= 2 && (
            <Card>
              <CardHeader title="Petrol price paid" description="₹ per litre at each fill-up" />
              <div className="h-40 px-1 pb-3 pt-3" role="img" aria-label="Line chart of petrol price per litre">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={a.prices} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="date" tickFormatter={formatShortDate} tick={axisTick} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} tickCount={4} tickFormatter={(v: number) => v.toFixed(1)} tick={axisTick} tickLine={false} axisLine={false} width={44} />
                    <Tooltip
                      cursor={{ stroke: 'var(--chart-axis)', strokeWidth: 1 }}
                      content={<ChartTooltip valueFormatter={(v) => `${formatINR(v)}/L`} labelFormatter={(d) => formatShortDate(d)} />}
                    />
                    <Line type="stepAfter" dataKey="price" name="Price" stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Spend by category */}
          <Card>
            <CardHeader title="Other expenses by category" description={`${formatINRWhole(a.cost.otherSpend)} in this period`} />
            {a.categories.length === 0 ? (
              <p className="px-4 pb-4 pt-2 text-sm text-muted-foreground">No non-fuel expenses in this period.</p>
            ) : (
              <ul className="space-y-3 p-4">
                {a.categories.map(({ category, amount }) => {
                  const { label, icon: Icon } = CATEGORY_META[category]
                  return (
                    <li key={category}>
                      <div className="flex items-center gap-2 text-[13px]">
                        <Icon className="size-4 text-muted-foreground" aria-hidden />
                        <span className="font-medium">{label}</span>
                        <span className="tabular ml-auto font-semibold">{formatINRWhole(amount)}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <div className="h-full rounded-full bg-chart-2" style={{ width: `${(amount / maxCategory) * 100}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
