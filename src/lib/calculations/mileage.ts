import type { FuelEntry } from '@/types/domain'
import { roundTo } from './money'

export type MileageInput = Pick<
  FuelEntry,
  'id' | 'date' | 'odometerKm' | 'quantityLitres' | 'isFullTank' | 'missedPreviousFill'
>

export interface MileageSegment {
  startEntryId: string
  /** Full-tank entry that closes the segment. */
  endEntryId: string
  startDate: string
  endDate: string
  distanceKm: number
  fuelLitres: number
  kmPerLitre: number
}

export type MileageSummary =
  | {
      status: 'confirmed'
      kmPerLitre: number
      latestKmPerLitre: number
      segments: MileageSegment[]
      totalDistanceKm: number
      totalFuelLitres: number
    }
  | { status: 'estimated'; kmPerLitre: number; reason: string; segments: [] }
  | { status: 'insufficient'; reason: string; segments: [] }

export function sortByOdometer<T extends Pick<FuelEntry, 'odometerKm' | 'date'>>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => a.odometerKm - b.odometerKm || a.date.localeCompare(b.date))
}

/**
 * Full-tank-to-full-tank mileage.
 *
 * distance      = current_full_odometer - previous_full_odometer
 * fuel_consumed = all fuel bought after the previous full tank, up to and
 *                 including the current full-tank refill
 *
 * The chain breaks (no segment) when an entry is flagged `missedPreviousFill`,
 * because unlogged fuel would inflate the result.
 */
export function computeMileageSegments(entries: readonly MileageInput[]): MileageSegment[] {
  const sorted = sortByOdometer(entries)
  const segments: MileageSegment[] = []

  let anchor: MileageInput | null = null
  let fuelSinceAnchor = 0
  let chainValid = false

  for (const entry of sorted) {
    if (entry.missedPreviousFill) chainValid = false
    if (anchor) fuelSinceAnchor += entry.quantityLitres
    if (!entry.isFullTank) continue

    if (anchor && chainValid) {
      const distanceKm = entry.odometerKm - anchor.odometerKm
      if (distanceKm > 0 && fuelSinceAnchor > 0) {
        segments.push({
          startEntryId: anchor.id,
          endEntryId: entry.id,
          startDate: anchor.date,
          endDate: entry.date,
          distanceKm,
          fuelLitres: roundTo(fuelSinceAnchor, 3),
          kmPerLitre: roundTo(distanceKm / fuelSinceAnchor, 2),
        })
      }
    }

    // This full tank becomes the anchor for the next segment.
    anchor = entry
    fuelSinceAnchor = 0
    chainValid = true
  }

  return segments
}

export function summariseMileage(entries: readonly MileageInput[]): MileageSummary {
  const segments = computeMileageSegments(entries)

  if (segments.length > 0) {
    const totalDistanceKm = segments.reduce((s, x) => s + x.distanceKm, 0)
    const totalFuelLitres = segments.reduce((s, x) => s + x.fuelLitres, 0)
    return {
      status: 'confirmed',
      // Distance-weighted average, not an average of averages.
      kmPerLitre: roundTo(totalDistanceKm / totalFuelLitres, 2),
      latestKmPerLitre: segments[segments.length - 1]!.kmPerLitre,
      segments,
      totalDistanceKm,
      totalFuelLitres: roundTo(totalFuelLitres, 3),
    }
  }

  const sorted = sortByOdometer(entries)
  if (sorted.length >= 2) {
    // Estimate: distance covered / fuel bought before the latest fill
    // (fuel from the latest fill has not been ridden yet).
    const first = sorted[0]!
    const last = sorted[sorted.length - 1]!
    const distance = last.odometerKm - first.odometerKm
    const fuel = sorted.slice(0, -1).reduce((s, e) => s + e.quantityLitres, 0)
    if (distance > 0 && fuel > 0) {
      return {
        status: 'estimated',
        kmPerLitre: roundTo(distance / fuel, 2),
        reason: 'Log two consecutive full-tank fill-ups for confirmed mileage.',
        segments: [],
      }
    }
  }

  return { status: 'insufficient', reason: 'Add at least two fill-ups to see mileage.', segments: [] }
}
