/**
 * Fuel tracking engine: business rules for fill-ups that depend on the rest of
 * the history. Shared by the form (instant feedback), the demo repository and
 * the tests. The database enforces the same hard rules (see
 * supabase/migrations), so the server stays authoritative.
 */
import type { FuelEntry } from '@/types/domain'
import {
  analyseFuelLog,
  sortByOdometer,
  summariseMileage,
  type FuelEntryInsight,
  type MileageInput,
  type MileageSummary,
} from '@/lib/calculations'
import { formatDate, formatKm, formatKmpl } from '@/lib/format'

/** Plausible motorcycle fuel economy. Outside this range the odometer or litres are probably mistyped. */
export const PLAUSIBLE_KMPL = { min: 8, max: 100 } as const

export type FuelCandidate = Pick<FuelEntry, 'date' | 'odometerKm' | 'quantityLitres' | 'isFullTank' | 'missedPreviousFill'>

export interface FuelFieldError {
  field: 'odometerKm' | 'date'
  message: string
}

export interface FuelEntryAssessment {
  /** Blocking problem; the entry must not be saved. */
  error: FuelFieldError | null
  /** Non-blocking hints (probably a typo, but could be real). */
  warnings: string[]
  /** How the entry would take part in mileage once saved. null when there is an error. */
  insight: FuelEntryInsight | null
}

export interface FuelAssessmentContext<T extends MileageInput> {
  history: readonly T[]
  /** Odometer when the bike was added. Fill-ups can't be below it. */
  initialOdometerKm?: number
  tankCapacityLitres?: number
  /** Id of the entry being edited: it is left out of the history checks. */
  editingId?: string
}

const CANDIDATE_ID = '__candidate__'
const km = (v: number) => formatKm(v)

/**
 * Hard rules, mirrored by the database:
 *  1. odometer >= the motorcycle's initial odometer;
 *  2. one fill-up per odometer reading (and no exact duplicates);
 *  3. odometer never goes backwards in time: an earlier date can't have a
 *     higher reading and a later date can't have a lower one. Same-day
 *     fill-ups may be in any odometer order.
 */
export function checkFuelEntry<T extends MileageInput>(
  candidate: FuelCandidate,
  ctx: FuelAssessmentContext<T>,
): FuelFieldError | null {
  const history = ctx.history.filter((e) => e.id !== ctx.editingId)

  if (ctx.initialOdometerKm !== undefined && candidate.odometerKm < ctx.initialOdometerKm) {
    return {
      field: 'odometerKm',
      message: `Odometer can’t be below ${km(ctx.initialOdometerKm)}, the reading when this bike was added.`,
    }
  }

  const sameReading = history.find((e) => e.odometerKm === candidate.odometerKm)
  if (sameReading) {
    const exactDuplicate =
      sameReading.date === candidate.date && Math.abs(sameReading.quantityLitres - candidate.quantityLitres) < 0.001
    return {
      field: 'odometerKm',
      message: exactDuplicate
        ? 'This fill-up has already been logged.'
        : `Another fill-up (${formatDate(sameReading.date)}) already has this odometer reading.`,
    }
  }

  const earlierHigher = history
    .filter((e) => e.date < candidate.date && e.odometerKm > candidate.odometerKm)
    .sort((a, b) => b.odometerKm - a.odometerKm)[0]
  if (earlierHigher) {
    return {
      field: 'odometerKm',
      message: `Odometer must be above ${km(earlierHigher.odometerKm)} (fill-up on ${formatDate(earlierHigher.date)}).`,
    }
  }

  const laterLower = history
    .filter((e) => e.date > candidate.date && e.odometerKm < candidate.odometerKm)
    .sort((a, b) => a.odometerKm - b.odometerKm)[0]
  if (laterLower) {
    return {
      field: 'odometerKm',
      message: `Odometer must be below ${km(laterLower.odometerKm)} (fill-up on ${formatDate(laterLower.date)}).`,
    }
  }

  return null
}

/** Full check plus soft warnings and a preview of the entry's mileage. */
export function assessFuelEntry<T extends MileageInput>(
  candidate: FuelCandidate,
  ctx: FuelAssessmentContext<T>,
): FuelEntryAssessment {
  const error = checkFuelEntry(candidate, ctx)
  if (error) return { error, warnings: [], insight: null }

  const entry = { ...candidate, id: ctx.editingId ?? CANDIDATE_ID }
  const insights = analyseFuelLog(withEntryUpserted(ctx.history, entry))
  const insight = insights.get(entry.id) ?? null
  const warnings: string[] = []

  const gap = insight?.distanceSincePreviousKm
  // Whatever was in the tank, it can't take the bike further than one full tank's range.
  if (gap && ctx.tankCapacityLitres && !candidate.missedPreviousFill && gap > ctx.tankCapacityLitres * PLAUSIBLE_KMPL.max) {
    warnings.push(
      `That’s ${km(gap)} since the previous fill-up — more than one tank’s range. Check the odometer, or mark “Missed a fill-up”.`,
    )
  }

  // Check every segment this entry touches, including the one after it that it may have reshaped.
  const touched = [...insights.values()]
    .map((i) => i.segment)
    .find(
      (seg) =>
        seg &&
        (seg.entryIds.includes(entry.id) || seg.startEntryId === entry.id) &&
        (seg.kmPerLitre < PLAUSIBLE_KMPL.min || seg.kmPerLitre > PLAUSIBLE_KMPL.max),
    )
  if (touched) {
    warnings.push(`This gives ${formatKmpl(touched.kmPerLitre)} for a tank, which looks unlikely. Check the odometer and litres.`)
  }

  return { error: null, warnings, insight }
}

// ---------------------------------------------------------------------------
// Applying changes to a history
// ---------------------------------------------------------------------------

/** Adds a new entry, or replaces the one with the same id. */
export function withEntryUpserted<T extends { id: string }>(history: readonly T[], entry: T): T[] {
  return history.some((e) => e.id === entry.id) ? history.map((e) => (e.id === entry.id ? entry : e)) : [...history, entry]
}

/**
 * Removes an entry. If it was flagged "missed a fill-up before this", the flag
 * moves to the next fill-up (by odometer): the unlogged fuel is still
 * unaccounted for, so mileage must not be computed across it. Mirrors the
 * `fuel_entries_carry_gap_on_delete` trigger.
 */
export function withEntryRemoved<T extends MileageInput>(
  history: readonly T[],
  id: string,
): { entries: T[]; gapMovedToId: string | null } {
  const removed = history.find((e) => e.id === id)
  const entries = history.filter((e) => e.id !== id)
  if (!removed?.missedPreviousFill) return { entries, gapMovedToId: null }

  const next = sortByOdometer(entries).find((e) => e.odometerKm > removed.odometerKm)
  if (!next || next.missedPreviousFill) return { entries, gapMovedToId: null }
  return {
    entries: entries.map((e) => (e.id === next.id ? { ...e, missedPreviousFill: true } : e)),
    gapMovedToId: next.id,
  }
}

// ---------------------------------------------------------------------------
// Impact of an edit or delete on mileage
// ---------------------------------------------------------------------------

export interface MileageImpact {
  before: MileageSummary
  after: MileageSummary
  /** True when any confirmed segment appears, disappears or changes. */
  changed: boolean
}

const segmentKey = (s: MileageSummary['segments'][number]) =>
  `${s.startEntryId}>${s.endEntryId}:${s.distanceKm}/${s.fuelLitres}`

export function mileageImpact(before: readonly MileageInput[], after: readonly MileageInput[]): MileageImpact {
  const b = summariseMileage(before)
  const a = summariseMileage(after)
  const keys = (s: MileageSummary) => s.segments.map(segmentKey).join('|')
  return { before: b, after: a, changed: keys(b) !== keys(a) || b.status !== a.status }
}

const headline = (s: MileageSummary) =>
  s.status === 'insufficient' ? 'no figure' : `${formatKmpl(s.kmPerLitre)}${s.status === 'estimated' ? ' (estimated)' : ''}`

/** One sentence for confirmation dialogs, or null when mileage is unaffected. */
export function describeMileageImpact(impact: MileageImpact): string | null {
  if (!impact.changed) return null
  const { before, after } = impact
  const from = headline(before)
  const to = headline(after)
  if (from === to) {
    return `Tank-by-tank figures will be recalculated; average mileage stays ${to}.`
  }
  return `Average mileage will change from ${from} to ${to}.`
}
