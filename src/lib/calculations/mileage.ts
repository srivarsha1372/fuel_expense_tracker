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
  /** Every entry whose fuel counts towards this segment (partials plus the closing full tank). */
  entryIds: string[]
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

/**
 * How one fill-up takes part in the mileage calculation.
 *
 * - `closes_segment`: a full tank that ends a confirmed full-to-full segment.
 * - `in_segment`:     a partial fill counted inside a confirmed segment.
 * - `baseline`:       a full tank that starts a chain but closes nothing (the first full tank, or the first after a gap).
 * - `open`:           fuel bought after the latest full tank; it counts once the next full tank is logged.
 * - `unmeasured`:     fuel that can never be measured (before the first full tank, or inside a broken chain).
 */
export type MileageRole = 'closes_segment' | 'in_segment' | 'baseline' | 'open' | 'unmeasured'

export interface FuelEntryInsight {
  role: MileageRole
  /** Odometer distance from the previous fill-up (by odometer), or null for the first one. */
  distanceSincePreviousKm: number | null
  /** The confirmed segment this entry belongs to (closes_segment and in_segment only). */
  segment: MileageSegment | null
}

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
  return walk(entries).segments
}

/** Per-entry breakdown of how each fill-up feeds the mileage figures. */
export function analyseFuelLog(entries: readonly MileageInput[]): Map<string, FuelEntryInsight> {
  return walk(entries).insights
}

function walk(entries: readonly MileageInput[]) {
  const sorted = sortByOdometer(entries)
  const segments: MileageSegment[] = []
  const insights = new Map<string, FuelEntryInsight>()

  let anchor: MileageInput | null = null
  let pending: MileageInput[] = [] // entries since the anchor
  let fuelSinceAnchor = 0
  let chainValid = false
  let previous: MileageInput | null = null

  for (const entry of sorted) {
    const insight: FuelEntryInsight = {
      role: 'unmeasured',
      distanceSincePreviousKm: previous ? entry.odometerKm - previous.odometerKm : null,
      segment: null,
    }
    insights.set(entry.id, insight)
    previous = entry

    if (entry.missedPreviousFill) {
      // Unknown fuel came before this entry: anything waiting in the chain can never be measured.
      chainValid = false
      for (const p of pending) insights.get(p.id)!.role = 'unmeasured'
      pending = []
    }

    if (!entry.isFullTank) {
      if (anchor && chainValid) {
        fuelSinceAnchor += entry.quantityLitres
        pending.push(entry)
        insight.role = 'open' // upgraded to in_segment when a full tank closes it
      }
      continue
    }

    insight.role = 'baseline'
    if (anchor && chainValid) {
      fuelSinceAnchor += entry.quantityLitres
      const distanceKm = entry.odometerKm - anchor.odometerKm
      if (distanceKm > 0 && fuelSinceAnchor > 0) {
        const segment: MileageSegment = {
          startEntryId: anchor.id,
          endEntryId: entry.id,
          entryIds: [...pending.map((p) => p.id), entry.id],
          startDate: anchor.date,
          endDate: entry.date,
          distanceKm,
          fuelLitres: roundTo(fuelSinceAnchor, 3),
          kmPerLitre: roundTo(distanceKm / fuelSinceAnchor, 2),
        }
        segments.push(segment)
        insight.role = 'closes_segment'
        insight.segment = segment
        for (const p of pending) Object.assign(insights.get(p.id)!, { role: 'in_segment', segment })
      }
    }

    // This full tank becomes the anchor for the next segment.
    anchor = entry
    pending = []
    fuelSinceAnchor = 0
    chainValid = true
  }

  return { segments, insights }
}

/**
 * Rough mileage when no full-to-full segment exists. Assumes the fuel bought
 * at each fill-up is used up by the next one, so for every consecutive pair it
 * counts the distance and the earlier fill's litres. Pairs across a gap
 * (`missedPreviousFill`) are skipped because the fuel used there is unknown.
 */
export function estimateMileage(entries: readonly MileageInput[]): number | null {
  const sorted = sortByOdometer(entries)
  let distance = 0
  let fuel = 0
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!
    const cur = sorted[i]!
    if (cur.missedPreviousFill) continue
    distance += cur.odometerKm - prev.odometerKm
    fuel += prev.quantityLitres
  }
  return distance > 0 && fuel > 0 ? roundTo(distance / fuel, 2) : null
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

  const estimate = entries.length >= 2 ? estimateMileage(entries) : null
  if (estimate !== null) {
    return {
      status: 'estimated',
      kmPerLitre: estimate,
      reason: 'Log two consecutive full-tank fill-ups for confirmed mileage.',
      segments: [],
    }
  }

  return { status: 'insufficient', reason: 'Add at least two fill-ups to see mileage.', segments: [] }
}
