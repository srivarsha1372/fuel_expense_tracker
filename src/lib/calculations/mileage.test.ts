import { describe, expect, it } from 'vitest'
import { analyseFuelLog, computeMileageSegments, estimateMileage, summariseMileage, type MileageInput } from './mileage'

/** Builds an entry; dates follow the odometer unless given. */
const e = (
  id: string,
  odometerKm: number,
  quantityLitres: number,
  opts: { partial?: boolean; missed?: boolean; date?: string } = {},
): MileageInput => ({
  id,
  odometerKm,
  quantityLitres,
  isFullTank: !opts.partial,
  missedPreviousFill: !!opts.missed,
  date: opts.date ?? `2026-01-${String(Math.floor(odometerKm / 100) % 28 + 1).padStart(2, '0')}`,
})

const roles = (entries: MileageInput[]) => Object.fromEntries([...analyseFuelLog(entries)].map(([id, i]) => [id, i.role]))

describe('segment boundaries', () => {
  it('needs two full tanks: one full tank alone gives no segment', () => {
    expect(computeMileageSegments([e('a', 1000, 10)])).toEqual([])
    expect(computeMileageSegments([])).toEqual([])
  })

  it('treats back-to-back full tanks as one segment each', () => {
    const segs = computeMileageSegments([e('a', 1000, 10), e('b', 1400, 8), e('c', 1700, 6), e('d', 2150, 9)])
    expect(segs.map((s) => [s.startEntryId, s.endEntryId, s.kmPerLitre])).toEqual([
      ['a', 'b', 50],
      ['b', 'c', 50],
      ['c', 'd', 50],
    ])
  })

  it('counts every partial between two full tanks plus the closing fill, but not the opening fill', () => {
    const [seg] = computeMileageSegments([
      e('a', 1000, 12),
      e('b', 1100, 2, { partial: true }),
      e('c', 1250, 3, { partial: true }),
      e('d', 1400, 3.5, { partial: true }),
      e('f', 1600, 3.5),
    ])
    expect(seg!.fuelLitres).toBe(12)
    expect(seg!.distanceKm).toBe(600)
    expect(seg!.kmPerLitre).toBe(50)
    expect(seg!.entryIds).toEqual(['b', 'c', 'd', 'f'])
  })

  it('ignores partials after the last full tank until a full tank closes them', () => {
    const entries = [e('a', 1000, 10), e('b', 1500, 10), e('c', 1700, 3, { partial: true })]
    expect(computeMileageSegments(entries)).toHaveLength(1)
    const s = summariseMileage(entries)
    expect(s.status === 'confirmed' && s.kmPerLitre).toBe(50)
  })

  it('handles only partial fills: never confirmed', () => {
    const s = summariseMileage([e('a', 1000, 5, { partial: true }), e('b', 1200, 4, { partial: true }), e('c', 1400, 4, { partial: true })])
    expect(s.status).toBe('estimated')
    expect(s.segments).toEqual([])
  })

  it('sorts by odometer, not by input order or date string order', () => {
    const shuffled = [e('c', 1500, 6), e('a', 1000, 10), e('b', 1200, 4, { partial: true })]
    expect(computeMileageSegments(shuffled)[0]!.kmPerLitre).toBe(50)
  })

  it('handles several fill-ups on the same day', () => {
    const d = '2026-03-01'
    const segs = computeMileageSegments([
      e('a', 1000, 10, { date: d }),
      e('b', 1005, 0.1, { date: d }), // topped up again a few km later
      e('c', 1405, 8, { date: '2026-03-04' }),
    ])
    expect(segs.map((s) => s.kmPerLitre)).toEqual([50, 50])
  })

  it('supports odometer readings with a decimal (numeric(8,1) in the database)', () => {
    expect(computeMileageSegments([e('a', 1000.5, 10), e('b', 1450.5, 9)])[0]!.kmPerLitre).toBe(50)
  })

  it('avoids floating-point drift when summing many small fills', () => {
    const [seg] = computeMileageSegments([
      e('a', 0, 10),
      e('b', 100, 0.1, { partial: true }),
      e('c', 200, 0.2, { partial: true }),
      e('d', 300, 0.3),
    ])
    expect(seg!.fuelLitres).toBe(0.6) // not 0.6000000000000001
    expect(seg!.kmPerLitre).toBe(500)
  })

  it('rounds km/L to two decimals', () => {
    expect(computeMileageSegments([e('a', 0, 10), e('b', 100, 3)])[0]!.kmPerLitre).toBe(33.33)
  })
})

describe('missed fill-ups (chain breaks)', () => {
  it('a missed fill-up on a full tank drops the segment ending there and restarts from it', () => {
    const segs = computeMileageSegments([e('a', 1000, 10), e('b', 1500, 5, { missed: true }), e('c', 1900, 8)])
    expect(segs.map((s) => [s.startEntryId, s.endEntryId])).toEqual([['b', 'c']])
  })

  it('a missed fill-up on a partial voids the whole open segment', () => {
    const entries = [
      e('a', 1000, 10),
      e('b', 1200, 4, { partial: true }),
      e('c', 1400, 3, { partial: true, missed: true }),
      e('d', 1700, 5),
      e('f', 2100, 8),
    ]
    const segs = computeMileageSegments(entries)
    expect(segs.map((s) => [s.startEntryId, s.endEntryId])).toEqual([['d', 'f']])
    expect(roles(entries)).toEqual({ a: 'baseline', b: 'unmeasured', c: 'unmeasured', d: 'baseline', f: 'closes_segment' })
  })

  it('a gap with no full tank after it leaves the earlier partials unmeasured, not open', () => {
    const entries = [e('a', 1000, 10), e('b', 1200, 4, { partial: true }), e('c', 1400, 3, { partial: true, missed: true })]
    expect(roles(entries)).toEqual({ a: 'baseline', b: 'unmeasured', c: 'unmeasured' })
  })

  it('a missed flag on the very first entry changes nothing', () => {
    expect(computeMileageSegments([e('a', 1000, 10, { missed: true }), e('b', 1400, 8)])[0]!.kmPerLitre).toBe(50)
  })

  it('consecutive gaps each restart the chain', () => {
    const segs = computeMileageSegments([
      e('a', 1000, 10),
      e('b', 1400, 8, { missed: true }),
      e('c', 1800, 8, { missed: true }),
      e('d', 2200, 8),
    ])
    expect(segs.map((s) => s.endEntryId)).toEqual(['d'])
  })
})

describe('per-entry analysis', () => {
  it('labels each entry by how it feeds mileage', () => {
    const entries = [
      e('p0', 900, 3, { partial: true }),
      e('a', 1000, 10),
      e('b', 1200, 4, { partial: true }),
      e('c', 1500, 6),
      e('d', 1700, 3, { partial: true }),
    ]
    expect(roles(entries)).toEqual({ p0: 'unmeasured', a: 'baseline', b: 'in_segment', c: 'closes_segment', d: 'open' })
  })

  it('links in-segment partials and the closing fill to the same segment', () => {
    const insights = analyseFuelLog([e('a', 1000, 10), e('b', 1200, 4, { partial: true }), e('c', 1500, 6)])
    expect(insights.get('b')!.segment).toBe(insights.get('c')!.segment)
    expect(insights.get('c')!.segment!.kmPerLitre).toBe(50)
    expect(insights.get('a')!.segment).toBeNull()
  })

  it('reports distance since the previous fill-up by odometer', () => {
    const insights = analyseFuelLog([e('c', 1500, 6), e('a', 1000, 10), e('b', 1200, 4, { partial: true })])
    expect(['a', 'b', 'c'].map((id) => insights.get(id)!.distanceSincePreviousKm)).toEqual([null, 200, 300])
  })
})

describe('summary: confirmed vs estimated vs insufficient', () => {
  it('reports totals and the latest tank alongside the average', () => {
    const s = summariseMileage([e('a', 0, 10), e('b', 500, 10), e('c', 800, 10)])
    expect(s.status).toBe('confirmed')
    if (s.status !== 'confirmed') return
    expect(s.kmPerLitre).toBe(40)
    expect(s.latestKmPerLitre).toBe(30)
    expect(s.totalDistanceKm).toBe(800)
    expect(s.totalFuelLitres).toBe(20)
  })

  it('is total distance over total fuel, not an average of per-tank averages', () => {
    const s = summariseMileage([e('a', 0, 10), e('b', 900, 10), e('c', 1000, 2)]) // tanks of 90 and 50 km/L
    expect(s.status === 'confirmed' && s.kmPerLitre).toBe(83.33) // 1000 km / 12 L; averaging the tanks would give 70
  })

  it('prefers confirmed figures even when other data would give a different estimate', () => {
    const s = summariseMileage([e('p', 500, 20, { partial: true }), e('a', 1000, 10), e('b', 1500, 10)])
    expect(s.status === 'confirmed' && s.kmPerLitre).toBe(50)
  })

  it('estimates when there are no two full tanks in a row', () => {
    const s = summariseMileage([e('a', 1000, 5, { partial: true }), e('b', 1250, 5, { partial: true }), e('c', 1500, 5)])
    expect(s.status).toBe('estimated')
    if (s.status === 'estimated') {
      expect(s.kmPerLitre).toBe(50)
      expect(s.reason).toMatch(/full-tank/)
    }
  })

  it('does not estimate across a missed fill-up', () => {
    const entries = [e('a', 1000, 10, { partial: true }), e('b', 1100, 4, { partial: true, missed: true }), e('c', 1300, 5, { partial: true })]
    // Only b -> c is usable: 200 km on b's 4 L. Spanning the gap would give 300 / 14.
    expect(estimateMileage(entries)).toBe(50)
  })

  it('is insufficient when every pair crosses a gap', () => {
    const s = summariseMileage([e('a', 1000, 5, { partial: true }), e('b', 1200, 5, { partial: true, missed: true })])
    expect(s.status).toBe('insufficient')
  })

  it('is insufficient with fewer than two entries', () => {
    expect(summariseMileage([]).status).toBe('insufficient')
    expect(summariseMileage([e('a', 1000, 10)]).status).toBe('insufficient')
  })
})
