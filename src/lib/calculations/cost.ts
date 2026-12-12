import type { Expense, FuelEntry } from '@/types/domain'
import { roundMoney } from './money'

/** Distance travelled across a set of odometer readings. */
export function distanceTravelled(readings: readonly number[]): number {
  if (readings.length < 2) return 0
  return Math.max(...readings) - Math.min(...readings)
}

export interface CostSummary {
  fuelSpend: number
  otherSpend: number
  totalSpend: number
  distanceKm: number
  /** null when there is no distance to divide by. */
  costPerKm: number | null
  fuelCostPerKm: number | null
}

/**
 * Cost per kilometre = total relevant expense / total distance travelled.
 *
 * Pass `baselineOdometerKm` (the last reading before the period) so distance
 * covers the whole period rather than only first-to-last fill inside it.
 */
export function summariseCost(
  fuel: readonly Pick<FuelEntry, 'totalAmount' | 'odometerKm'>[],
  expenses: readonly Pick<Expense, 'amount'>[],
  baselineOdometerKm?: number,
): CostSummary {
  const fuelSpend = roundMoney(fuel.reduce((s, f) => s + f.totalAmount, 0))
  const otherSpend = roundMoney(expenses.reduce((s, e) => s + e.amount, 0))
  const totalSpend = roundMoney(fuelSpend + otherSpend)
  const readings = fuel.map((f) => f.odometerKm)
  if (baselineOdometerKm !== undefined && readings.length > 0) readings.push(baselineOdometerKm)
  const distanceKm = distanceTravelled(readings)
  return {
    fuelSpend,
    otherSpend,
    totalSpend,
    distanceKm,
    costPerKm: distanceKm > 0 ? roundMoney(totalSpend / distanceKm) : null,
    fuelCostPerKm: distanceKm > 0 ? roundMoney(fuelSpend / distanceKm) : null,
  }
}
