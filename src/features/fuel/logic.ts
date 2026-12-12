import type { FuelEntry } from '@/types/domain'
import { sortByOdometer } from '@/lib/calculations'

type Candidate = Pick<FuelEntry, 'date' | 'odometerKm' | 'quantityLitres'>

/**
 * Business-rule checks against existing history. Shared by the form (instant
 * feedback) and the repository (authoritative), so logic lives in one place.
 * Returns a user-facing error, or null when the entry is acceptable.
 */
export function checkFuelEntryAgainstHistory(
  candidate: Candidate,
  history: readonly FuelEntry[],
): { field: 'odometerKm' | 'date'; message: string } | null {
  const duplicate = history.find(
    (e) =>
      e.odometerKm === candidate.odometerKm &&
      e.date === candidate.date &&
      Math.abs(e.quantityLitres - candidate.quantityLitres) < 0.001,
  )
  if (duplicate) return { field: 'odometerKm', message: 'This fill-up has already been logged.' }

  if (history.some((e) => e.odometerKm === candidate.odometerKm)) {
    return { field: 'odometerKm', message: 'Another fill-up already has this odometer reading.' }
  }

  // Odometer must increase with date.
  const sorted = sortByOdometer(history)
  const before = sorted.filter((e) => e.date <= candidate.date).at(-1)
  const laterLower = sorted.find((e) => e.date > candidate.date && e.odometerKm < candidate.odometerKm)
  if (before && candidate.odometerKm < before.odometerKm) {
    return {
      field: 'odometerKm',
      message: `Odometer must be above ${before.odometerKm.toLocaleString('en-IN')} km (fill-up on ${before.date}).`,
    }
  }
  if (laterLower) {
    return { field: 'odometerKm', message: `A later fill-up (${laterLower.date}) has a lower odometer reading.` }
  }
  return null
}

export function latestEntry(history: readonly FuelEntry[]): FuelEntry | undefined {
  return sortByOdometer(history).at(-1)
}
