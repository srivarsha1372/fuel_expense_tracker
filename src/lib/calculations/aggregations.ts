import type { Expense, ExpenseCategory, FuelEntry } from '@/types/domain'
import { lastMonthKeys, monthKey } from '@/lib/date'
import { roundMoney, roundTo } from './money'
import { computeMileageSegments } from './mileage'
import { summariseCost, type CostSummary } from './cost'

export interface MonthlySpend {
  month: string
  fuel: number
  other: number
  total: number
  litres: number
}

export function monthlySpend(
  fuel: readonly FuelEntry[],
  expenses: readonly Expense[],
  endIso: string,
  months: number,
): MonthlySpend[] {
  const rows = new Map<string, MonthlySpend>(
    lastMonthKeys(endIso, months).map((m) => [m, { month: m, fuel: 0, other: 0, total: 0, litres: 0 }]),
  )
  for (const f of fuel) {
    const row = rows.get(monthKey(f.date))
    if (row) {
      row.fuel += f.totalAmount
      row.litres += f.quantityLitres
    }
  }
  for (const e of expenses) {
    const row = rows.get(monthKey(e.date))
    if (row) row.other += e.amount
  }
  return [...rows.values()].map((r) => ({
    ...r,
    fuel: roundMoney(r.fuel),
    other: roundMoney(r.other),
    total: roundMoney(r.fuel + r.other),
    litres: roundTo(r.litres, 2),
  }))
}

export function spendByCategory(expenses: readonly Expense[]): { category: ExpenseCategory; amount: number }[] {
  const totals = new Map<ExpenseCategory, number>()
  for (const e of expenses) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount)
  return [...totals.entries()]
    .map(([category, amount]) => ({ category, amount: roundMoney(amount) }))
    .sort((a, b) => b.amount - a.amount)
}

export function mileageTrend(fuel: readonly FuelEntry[]): { date: string; kmPerLitre: number }[] {
  return computeMileageSegments(fuel).map((s) => ({ date: s.endDate, kmPerLitre: s.kmPerLitre }))
}

export function priceTrend(fuel: readonly FuelEntry[]): { date: string; price: number }[] {
  return [...fuel].sort((a, b) => a.date.localeCompare(b.date)).map((f) => ({ date: f.date, price: f.pricePerLitre }))
}

export function inPeriod<T extends { date: string }>(items: readonly T[], fromIso: string, toIso: string): T[] {
  return items.filter((i) => i.date >= fromIso && i.date <= toIso)
}

/** Cost summary for a date window, measuring distance from the last reading before the window. */
export function periodCost(
  fuel: readonly FuelEntry[],
  expenses: readonly Expense[],
  fromIso: string,
  toIso: string,
): CostSummary {
  const before = fuel.filter((f) => f.date < fromIso)
  const baseline = before.length ? Math.max(...before.map((f) => f.odometerKm)) : undefined
  return summariseCost(inPeriod(fuel, fromIso, toIso), inPeriod(expenses, fromIso, toIso), baseline)
}
