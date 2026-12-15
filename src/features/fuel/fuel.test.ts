import { describe, expect, it } from 'vitest'
import type { FuelEntry } from '@/types/domain'
import { analyseFuelLog, fuelTotal, litresForAmount, roundMoney, summariseMileage } from '@/lib/calculations'
import { createFuelFormSchema, type FuelFormInput } from './schema'
import {
  assessFuelEntry,
  checkFuelEntry,
  describeMileageImpact,
  mileageImpact,
  withEntryRemoved,
  withEntryUpserted,
} from './logic'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function fill(
  id: string,
  date: string,
  odometerKm: number,
  quantityLitres: number,
  opts: Partial<Pick<FuelEntry, 'isFullTank' | 'missedPreviousFill' | 'pricePerLitre'>> = {},
): FuelEntry {
  const pricePerLitre = opts.pricePerLitre ?? 102.86
  return {
    id,
    motorcycleId: 'bike',
    date,
    odometerKm,
    quantityLitres,
    pricePerLitre,
    totalAmount: fuelTotal(quantityLitres, pricePerLitre),
    isFullTank: opts.isFullTank ?? true,
    missedPreviousFill: opts.missedPreviousFill ?? false,
    fuelType: 'petrol',
    station: null,
    notes: null,
    createdAt: '',
  }
}
const partial = { isFullTank: false } as const

/**
 * f1 F 10000 ─┐ 500 km / (4 + 6) L = 50 km/L
 * f2 P 10200  │
 * f3 F 10500 ─┤ 400 km / 10 L = 40 km/L
 * f4 F 10900 ─┘
 * f5 P 11100   open (waits for the next full tank)
 * Average: 900 km / 20 L = 45 km/L
 */
const LOG: readonly FuelEntry[] = [
  fill('f1', '2026-01-01', 10000, 10),
  fill('f2', '2026-01-05', 10200, 4, partial),
  fill('f3', '2026-01-10', 10500, 6),
  fill('f4', '2026-01-15', 10900, 10),
  fill('f5', '2026-01-20', 11100, 3, partial),
]

const get = (id: string) => LOG.find((f) => f.id === id)!
const edit = (id: string, patch: Partial<FuelEntry>) => withEntryUpserted(LOG, { ...get(id), ...patch })
const kmpls = (entries: readonly FuelEntry[]) => summariseMileage(entries).segments.map((s) => s.kmPerLitre)
const average = (entries: readonly FuelEntry[]) => {
  const s = summariseMileage(entries)
  return s.status === 'insufficient' ? null : s.kmPerLitre
}

// ---------------------------------------------------------------------------
// Form schema
// ---------------------------------------------------------------------------

const schema = createFuelFormSchema({ tankCapacityLitres: 13, today: '2026-06-15' })
const base: FuelFormInput = {
  mode: 'litres',
  pricePerLitre: '102.86',
  quantity: '8.5',
  amount: '',
  odometerKm: '12450',
  date: '2026-06-15',
  isFullTank: true,
  missedPreviousFill: false,
  fuelType: 'petrol',
  station: '  ',
  notes: '',
}

describe('fuel form schema', () => {
  it('parses a litres entry', () => {
    const r = schema.safeParse(base)
    expect(r.success).toBe(true)
    if (r.success) {
      expect(r.data.quantityLitres).toBe(8.5)
      expect(r.data.station).toBeNull()
    }
  })
  it('derives litres from amount paid', () => {
    const r = schema.safeParse({ ...base, mode: 'amount', quantity: '', amount: '500' })
    expect(r.success && r.data.quantityLitres).toBe(4.861)
  })
  it('keeps the partial and missed-fill flags', () => {
    const r = schema.safeParse({ ...base, isFullTank: false, missedPreviousFill: true })
    expect(r.success && [r.data.isFullTank, r.data.missedPreviousFill]).toEqual([false, true])
  })
  it('accepts a comma as the decimal separator', () => {
    const r = schema.safeParse({ ...base, quantity: '8,5' })
    expect(r.success && r.data.quantityLitres).toBe(8.5)
  })
  it('rejects more fuel than the tank holds, by litres or by amount', () => {
    expect(schema.safeParse({ ...base, quantity: '25' }).success).toBe(false)
    expect(schema.safeParse({ ...base, mode: 'amount', amount: '5000' }).success).toBe(false)
  })
  it('rejects future dates, fractional odometer and bad numbers', () => {
    expect(schema.safeParse({ ...base, date: '2026-06-16' }).success).toBe(false)
    expect(schema.safeParse({ ...base, odometerKm: '12450.5' }).success).toBe(false)
    expect(schema.safeParse({ ...base, pricePerLitre: 'abc' }).success).toBe(false)
    expect(schema.safeParse({ ...base, odometerKm: '-5' }).success).toBe(false)
    expect(schema.safeParse({ ...base, quantity: '0' }).success).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Automatic cost calculations
// ---------------------------------------------------------------------------

describe('cost calculations', () => {
  it('total = litres × price, rounded to paise like the database', () => {
    expect(fuelTotal(9.4, 102.86)).toBe(966.88) // 966.884
    expect(fuelTotal(4.865, 102.86)).toBe(500.41) // 500.4139
    expect(fuelTotal(1.115, 100)).toBe(111.5)
    expect(fuelTotal(0.005, 1)).toBe(0.01) // half rounds up, as numeric round() does
  })

  it('paying by amount round-trips to the same total within a paisa', () => {
    for (const [amount, price] of [[500, 102.86], [300, 104.21], [1000, 96.72], [250, 109.99]] as const) {
      const litres = litresForAmount(amount, price)
      expect(Math.abs(fuelTotal(litres, price) - amount)).toBeLessThanOrEqual(0.06) // 3-decimal litres
    }
  })

  it('recomputes the total when an edit changes litres or price', () => {
    const edited = fill('x', '2026-01-01', 1000, 8, { pricePerLitre: 104.5 })
    expect(edited.totalAmount).toBe(836)
  })

  it('sums totals without floating-point drift', () => {
    const totals = Array.from({ length: 10 }, (_, i) => fill(`t${i}`, '2026-01-01', i, 0.1, { pricePerLitre: 1 }).totalAmount)
    expect(roundMoney(totals.reduce((s, t) => s + t, 0))).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// Odometer validation
// ---------------------------------------------------------------------------

describe('odometer validation', () => {
  const ctx = { history: LOG, initialOdometerKm: 9000 }
  const c = (date: string, odometerKm: number, quantityLitres = 5) => ({
    date,
    odometerKm,
    quantityLitres,
    isFullTank: true,
    missedPreviousFill: false,
  })

  it('accepts the next fill-up', () => {
    expect(checkFuelEntry(c('2026-01-25', 11400), ctx)).toBeNull()
  })

  it('rejects a reading below the bike’s initial odometer, and allows exactly the initial reading', () => {
    expect(checkFuelEntry(c('2025-12-01', 8999), ctx)?.message).toMatch(/can’t be below 9,000 km/)
    expect(checkFuelEntry(c('2025-12-01', 9000), ctx)).toBeNull()
  })

  it('detects an exact duplicate (same date, odometer and litres)', () => {
    expect(checkFuelEntry(c('2026-01-10', 10500, 6), ctx)?.message).toMatch(/already been logged/)
  })

  it('rejects a second fill-up at the same odometer reading', () => {
    const err = checkFuelEntry(c('2026-01-11', 10500, 2), ctx)
    expect(err?.field).toBe('odometerKm')
    expect(err?.message).toMatch(/already has this odometer reading/)
  })

  it('rejects a later date with a lower reading, naming the tightest bound', () => {
    expect(checkFuelEntry(c('2026-01-25', 11000), ctx)?.message).toMatch(/above 11,100 km/)
  })

  it('rejects an earlier date with a higher reading, naming the tightest bound', () => {
    expect(checkFuelEntry(c('2026-01-07', 10950), ctx)?.message).toMatch(/below 10,500 km/)
  })

  it('accepts a consistent back-dated entry between two others', () => {
    expect(checkFuelEntry(c('2026-01-07', 10350), ctx)).toBeNull()
  })

  it('accepts several fill-ups on the same day in any odometer order (matches the database)', () => {
    // f2 is on 01-05 at 10,200 km; a second fill that day at a lower reading is fine.
    expect(checkFuelEntry(c('2026-01-05', 10150), ctx)).toBeNull()
    expect(checkFuelEntry(c('2026-01-05', 10250), ctx)).toBeNull()
    // …but still not past a fill-up on a later date.
    expect(checkFuelEntry(c('2026-01-05', 10600), ctx)).not.toBeNull()
  })

  it('works with an empty history', () => {
    expect(checkFuelEntry(c('2026-01-01', 0), { history: [] })).toBeNull()
  })
})

describe('validating edits of existing entries', () => {
  const ctx = (editingId?: string) => ({ history: LOG, initialOdometerKm: 9000, editingId })
  const asCandidate = (f: FuelEntry) => ({ ...f })

  it('saving an unchanged entry is allowed when it is excluded from the checks', () => {
    expect(checkFuelEntry(asCandidate(get('f3')), ctx('f3'))).toBeNull()
    // Without editingId the entry collides with itself.
    expect(checkFuelEntry(asCandidate(get('f3')), ctx())).not.toBeNull()
  })

  it('allows correcting the odometer within its neighbours', () => {
    expect(checkFuelEntry({ ...get('f3'), odometerKm: 10550 }, ctx('f3'))).toBeNull()
  })

  it('rejects moving the odometer past a later fill-up without changing the date', () => {
    expect(checkFuelEntry({ ...get('f3'), odometerKm: 10950 }, ctx('f3'))?.message).toMatch(/below 10,900 km/)
  })

  it('allows moving an entry later when both date and odometer move consistently', () => {
    expect(checkFuelEntry({ ...get('f2'), date: '2026-01-12', odometerKm: 10700 }, ctx('f2'))).toBeNull()
  })

  it('rejects taking another entry’s odometer reading', () => {
    expect(checkFuelEntry({ ...get('f2'), odometerKm: 10500 }, ctx('f2'))?.message).toMatch(/already has this odometer/)
  })

  it('rejects editing the first fill-up below the initial odometer', () => {
    expect(checkFuelEntry({ ...get('f1'), odometerKm: 8000 }, ctx('f1'))?.message).toMatch(/can’t be below/)
  })
})

describe('assessment: warnings and mileage preview', () => {
  const ctx = { history: LOG, initialOdometerKm: 9000, tankCapacityLitres: 13 }
  const next = (odometerKm: number, quantityLitres: number, extra: Partial<FuelEntry> = {}) => ({
    date: '2026-01-25',
    odometerKm,
    quantityLitres,
    isFullTank: true,
    missedPreviousFill: false,
    ...extra,
  })

  it('previews confirmed mileage for a closing full tank (partial f5 included)', () => {
    const a = assessFuelEntry(next(11300, 7), ctx)
    expect(a.error).toBeNull()
    expect(a.warnings).toEqual([])
    expect(a.insight?.role).toBe('closes_segment')
    expect(a.insight?.segment?.fuelLitres).toBe(10) // 3 L partial + 7 L
    expect(a.insight?.segment?.kmPerLitre).toBe(40) // 400 km
  })

  it('previews a partial as waiting for the next full tank', () => {
    expect(assessFuelEntry(next(11300, 3, { isFullTank: false }), ctx).insight?.role).toBe('open')
  })

  it('previews a gap-flagged full tank as starting a new reading', () => {
    expect(assessFuelEntry(next(11300, 7, { missedPreviousFill: true }), ctx).insight?.role).toBe('baseline')
  })

  it('warns, without blocking, when the distance exceeds one tank’s range', () => {
    const a = assessFuelEntry(next(11100 + 1400, 7), ctx) // 13 L × 100 km/L = 1,300 km max
    expect(a.error).toBeNull()
    expect(a.warnings.join(' ')).toMatch(/more than one tank’s range/)
  })

  it('does not warn about range when a missed fill-up explains the distance', () => {
    expect(assessFuelEntry(next(11100 + 1400, 7, { missedPreviousFill: true }), ctx).warnings).toEqual([])
  })

  it('warns about implausibly low or high mileage', () => {
    const low = assessFuelEntry(next(11150, 30), ctx) // 250 km / 33 L
    expect(low.insight?.segment?.kmPerLitre).toBe(7.58)
    expect(low.warnings.join(' ')).toMatch(/7\.6 km\/L for a tank, which looks unlikely/)
    const high = assessFuelEntry(next(11350, 1), ctx) // 450 km / 4 L
    expect(high.warnings.join(' ')).toMatch(/112\.5 km\/L/)
    const normal = assessFuelEntry(next(11150, 2), ctx) // 250 km / 5 L
    expect(normal.warnings).toEqual([])
  })

  it('warns when an edit reshapes the following tank into an implausible figure', () => {
    // Moving f3 just below f4 leaves 10 L for 10 km in the tank f3 → f4.
    const a = assessFuelEntry({ ...get('f3'), odometerKm: 10890 }, { ...ctx, editingId: 'f3' })
    expect(a.error).toBeNull()
    expect(a.warnings.join(' ')).toMatch(/gives 1 km\/L/)
  })

  it('returns the error and no preview when the entry is invalid', () => {
    const a = assessFuelEntry(next(10000, 7), ctx)
    expect(a.error).not.toBeNull()
    expect(a.insight).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// Historical edits: mileage is recomputed from the whole history
// ---------------------------------------------------------------------------

describe('historical edits', () => {
  it('baseline log', () => {
    expect(kmpls(LOG)).toEqual([50, 40])
    expect(average(LOG)).toBe(45)
  })

  it('changing a partial’s litres changes only its tank', () => {
    const after = edit('f2', { quantityLitres: 6.5 })
    expect(kmpls(after)).toEqual([40, 40]) // 500 / 12.5
    expect(average(after)).toBe(40) // 900 / 22.5
  })

  it('turning a full tank into a partial merges its two tanks', () => {
    const after = edit('f3', { isFullTank: false })
    expect(kmpls(after)).toEqual([45]) // 900 km / (4 + 6 + 10) L
    expect(analyseFuelLog(after).get('f3')!.role).toBe('in_segment')
  })

  it('turning a partial into a full tank splits its tank', () => {
    const after = edit('f2', { isFullTank: true })
    expect(kmpls(after)).toEqual([50, 50, 40]) // 200/4, 300/6, 400/10
  })

  it('turning the trailing partial into a full tank closes a new tank', () => {
    expect(kmpls(edit('f5', { isFullTank: true }))).toEqual([50, 40, 66.67])
  })

  it('flagging a missed fill-up removes the tank that ends there', () => {
    const after = edit('f4', { missedPreviousFill: true })
    expect(kmpls(after)).toEqual([50])
    expect(analyseFuelLog(after).get('f4')!.role).toBe('baseline')
  })

  it('clearing a missed-fill flag restores the tank', () => {
    const flagged = edit('f4', { missedPreviousFill: true })
    const restored = withEntryUpserted(flagged, { ...get('f4'), missedPreviousFill: false })
    expect(kmpls(restored)).toEqual([50, 40])
  })

  it('correcting an odometer moves distance between neighbouring tanks', () => {
    const after = edit('f3', { odometerKm: 10550 })
    expect(kmpls(after)).toEqual([55, 35])
    expect(average(after)).toBe(45) // total distance and fuel are unchanged
  })

  it('correcting the first full tank’s odometer changes the first tank only', () => {
    expect(kmpls(edit('f1', { odometerKm: 9800 }))).toEqual([70, 40])
  })

  it('moving a partial to a later position re-assigns its fuel to the other tank', () => {
    const after = edit('f2', { date: '2026-01-12', odometerKm: 10700 })
    expect(kmpls(after)).toEqual([83.33, 28.57]) // 500/6 and 400/14
  })

  it('price and note edits leave mileage untouched', () => {
    const after = edit('f3', { pricePerLitre: 110, notes: 'corrected receipt' })
    const impact = mileageImpact(LOG, after)
    expect(impact.changed).toBe(false)
    expect(describeMileageImpact(impact)).toBeNull()
  })

  it('upserting never mutates the original history', () => {
    const snapshot = structuredClone(LOG)
    edit('f3', { isFullTank: false })
    expect(LOG).toEqual(snapshot)
  })
})

// ---------------------------------------------------------------------------
// Deleting records
// ---------------------------------------------------------------------------

describe('deleting records', () => {
  const remove = (id: string, history: readonly FuelEntry[] = LOG) => withEntryRemoved(history, id)

  it('deleting a full tank between two others merges their tanks', () => {
    const { entries } = remove('f3')
    expect(kmpls(entries)).toEqual([64.29]) // 900 km / (4 + 10) L
  })

  it('deleting the first full tank leaves earlier partials unmeasured', () => {
    const { entries } = remove('f1')
    expect(kmpls(entries)).toEqual([40])
    expect(analyseFuelLog(entries).get('f2')!.role).toBe('unmeasured')
    expect(analyseFuelLog(entries).get('f3')!.role).toBe('baseline')
  })

  it('deleting a partial removes its fuel from its tank', () => {
    expect(kmpls(remove('f2').entries)).toEqual([83.33, 40])
  })

  it('deleting the closing full tank re-opens the tank: later partials wait for the next full', () => {
    const { entries } = remove('f4')
    expect(kmpls(entries)).toEqual([50])
    expect(analyseFuelLog(entries).get('f5')!.role).toBe('open')
  })

  it('deleting the trailing open partial does not change mileage', () => {
    const impact = mileageImpact(LOG, remove('f5').entries)
    expect(impact.changed).toBe(false)
  })

  it('deleting down to one entry falls back to "insufficient", and to nothing at all', () => {
    let h: FuelEntry[] = [...LOG]
    for (const id of ['f2', 'f3', 'f4', 'f5']) h = remove(id, h).entries
    expect(summariseMileage(h).status).toBe('insufficient')
    expect(remove('f1', h).entries).toEqual([])
    expect(summariseMileage([]).status).toBe('insufficient')
  })

  it('deleting an unknown id changes nothing', () => {
    expect(remove('nope')).toEqual({ entries: [...LOG], gapMovedToId: null })
  })

  describe('missed fill-up flags', () => {
    // g2 was logged after an unlogged fill-up; only g2 → g3 is measurable.
    const GAP: readonly FuelEntry[] = [
      fill('g1', '2026-02-01', 20000, 10),
      fill('g2', '2026-02-10', 20500, 6, { missedPreviousFill: true }),
      fill('g3', '2026-02-15', 20900, 10),
      fill('g4', '2026-02-20', 21300, 8),
    ]

    it('moves the flag to the next fill-up so mileage never spans unlogged fuel', () => {
      const { entries, gapMovedToId } = remove('g2', GAP)
      expect(gapMovedToId).toBe('g3')
      expect(entries.find((f) => f.id === 'g3')!.missedPreviousFill).toBe(true)
      // Without the carry-over, g1 → g3 would read 900 km / 10 L = 90 km/L.
      expect(kmpls(entries)).toEqual([50])
    })

    it('does not touch the next fill-up if it is already flagged', () => {
      const both = withEntryUpserted(GAP, { ...GAP[2]!, missedPreviousFill: true })
      expect(remove('g2', both).gapMovedToId).toBeNull()
    })

    it('has nothing to carry when the flagged entry is the latest', () => {
      const last = withEntryUpserted(GAP, { ...GAP[3]!, missedPreviousFill: true })
      expect(remove('g4', last).gapMovedToId).toBeNull()
    })

    it('never moves the flag backwards', () => {
      const { entries } = remove('g2', GAP)
      expect(entries.find((f) => f.id === 'g1')!.missedPreviousFill).toBe(false)
    })

    it('deleting an unflagged entry never adds a flag', () => {
      expect(remove('g3', GAP).gapMovedToId).toBeNull()
      expect(remove('g3', GAP).entries.filter((f) => f.missedPreviousFill).map((f) => f.id)).toEqual(['g2'])
    })

    it('does not mutate the original history', () => {
      remove('g2', GAP)
      expect(GAP[2]!.missedPreviousFill).toBe(false)
    })
  })
})

describe('describing the impact of a change', () => {
  it('reports a changed average', () => {
    expect(describeMileageImpact(mileageImpact(LOG, withEntryRemoved(LOG, 'f3').entries))).toBe(
      'Average mileage will change from 45 km/L to 64.3 km/L.',
    )
  })

  it('reports recalculated tanks when the average stays the same', () => {
    expect(describeMileageImpact(mileageImpact(LOG, edit('f3', { odometerKm: 10550 })))).toMatch(/recalculated.*stays 45 km\/L/)
  })

  it('reports losing confirmed mileage', () => {
    const two = [fill('a', '2026-01-01', 1000, 10), fill('b', '2026-01-05', 1400, 8)]
    expect(describeMileageImpact(mileageImpact(two, withEntryRemoved(two, 'b').entries))).toBe(
      'Average mileage will change from 50 km/L to no figure.',
    )
  })

  it('labels estimated figures', () => {
    const three = [fill('a', '2026-01-01', 1000, 10), fill('b', '2026-01-05', 1400, 8, partial), fill('c', '2026-01-09', 1800, 8)]
    const after = withEntryUpserted(three, { ...three[2]!, isFullTank: false })
    // 800 km over the 10 L + 8 L bought before the last fill.
    expect(describeMileageImpact(mileageImpact(three, after))).toBe('Average mileage will change from 50 km/L to 44.4 km/L (estimated).')
  })
})
