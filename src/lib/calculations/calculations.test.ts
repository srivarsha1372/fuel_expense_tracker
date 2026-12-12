import { describe, expect, it } from 'vitest'
import type { MaintenanceReminder } from '@/types/domain'
import { computeMileageSegments, summariseMileage, type MileageInput } from './mileage'
import { fuelTotal, litresForAmount, roundMoney } from './money'
import { summariseCost } from './cost'
import { reminderStatus } from './maintenance'

let seq = 0
const fill = (odometerKm: number, quantityLitres: number, isFullTank = true, missedPreviousFill = false): MileageInput => ({
  id: `e${++seq}`,
  date: `2026-01-${String(seq).padStart(2, '0')}`,
  odometerKm,
  quantityLitres,
  isFullTank,
  missedPreviousFill,
})

describe('money', () => {
  it('computes total = quantity * price rounded to paise', () => {
    expect(fuelTotal(5.23, 104.21)).toBe(545.02)
    expect(fuelTotal(10, 102.5)).toBe(1025)
  })
  it('converts amount to litres', () => {
    expect(litresForAmount(500, 104.21)).toBe(4.798)
    expect(litresForAmount(500, 0)).toBe(0)
  })
  it('rounds money safely', () => {
    expect(roundMoney(1.005)).toBe(1.01)
    expect(roundMoney(0.1 + 0.2)).toBe(0.3)
  })
})

describe('full-tank-to-full-tank mileage', () => {
  it('computes a single segment between two full tanks', () => {
    const segs = computeMileageSegments([fill(1000, 10), fill(1450, 9)])
    expect(segs).toHaveLength(1)
    expect(segs[0]!.distanceKm).toBe(450)
    expect(segs[0]!.fuelLitres).toBe(9)
    expect(segs[0]!.kmPerLitre).toBe(50)
  })

  it('includes partial fills between full tanks and the closing full fill', () => {
    const segs = computeMileageSegments([fill(1000, 10), fill(1200, 4, false), fill(1500, 6)])
    expect(segs).toHaveLength(1)
    expect(segs[0]!.distanceKm).toBe(500)
    expect(segs[0]!.fuelLitres).toBe(10)
    expect(segs[0]!.kmPerLitre).toBe(50)
  })

  it('ignores fuel bought before the first full tank', () => {
    const segs = computeMileageSegments([fill(900, 3, false), fill(1000, 10), fill(1400, 8)])
    expect(segs).toHaveLength(1)
    expect(segs[0]!.fuelLitres).toBe(8)
  })

  it('sorts by odometer regardless of input order', () => {
    const segs = computeMileageSegments([fill(1500, 6), fill(1000, 10), fill(1200, 4, false)])
    expect(segs[0]!.kmPerLitre).toBe(50)
  })

  it('breaks the chain when a fill-up was missed', () => {
    const segs = computeMileageSegments([fill(1000, 10), fill(1500, 5, true, true), fill(1900, 8)])
    expect(segs).toHaveLength(1)
    expect(segs[0]!.distanceKm).toBe(400)
  })

  it('reports distance-weighted confirmed mileage', () => {
    const s = summariseMileage([fill(0, 10), fill(500, 10), fill(800, 10)])
    expect(s.status).toBe('confirmed')
    if (s.status === 'confirmed') {
      expect(s.kmPerLitre).toBe(40) // 800 km / 20 L, not avg(50, 30)
      expect(s.latestKmPerLitre).toBe(30)
    }
  })

  it('does not confirm mileage without two full tanks', () => {
    const s = summariseMileage([fill(1000, 5, false), fill(1250, 5, false), fill(1500, 5)])
    expect(s.status).toBe('estimated')
    if (s.status === 'estimated') expect(s.kmPerLitre).toBe(50)
  })

  it('reports insufficient data for fewer than two entries', () => {
    expect(summariseMileage([]).status).toBe('insufficient')
    expect(summariseMileage([fill(1000, 10)]).status).toBe('insufficient')
  })
})

describe('cost per km', () => {
  it('divides total spend by distance travelled', () => {
    const c = summariseCost(
      [
        { totalAmount: 1000, odometerKm: 1000 },
        { totalAmount: 500, odometerKm: 1500 },
      ],
      [{ amount: 500 }],
    )
    expect(c.totalSpend).toBe(2000)
    expect(c.distanceKm).toBe(500)
    expect(c.costPerKm).toBe(4)
    expect(c.fuelCostPerKm).toBe(3)
  })
  it('measures distance from the baseline before the period', () => {
    const c = summariseCost([{ totalAmount: 500, odometerKm: 1500 }], [], 1000)
    expect(c.distanceKm).toBe(500)
    expect(c.costPerKm).toBe(1)
  })
  it('returns null cost per km without distance', () => {
    expect(summariseCost([{ totalAmount: 100, odometerKm: 10 }], []).costPerKm).toBeNull()
  })
})

describe('maintenance reminders', () => {
  const base: MaintenanceReminder = {
    id: 'r1',
    motorcycleId: 'm1',
    title: 'Oil change',
    intervalKm: 3000,
    intervalMonths: 6,
    lastDoneDate: '2026-01-01',
    lastDoneOdometerKm: 10000,
  }
  it('is ok when well within limits', () => {
    expect(reminderStatus(base, 11000, '2026-02-01').state).toBe('ok')
  })
  it('is due soon near the km limit', () => {
    expect(reminderStatus(base, 12800, '2026-02-01').state).toBe('due_soon')
  })
  it('is overdue when time limit passes first', () => {
    const s = reminderStatus(base, 11000, '2026-07-05')
    expect(s.state).toBe('overdue')
    expect(s.daysRemaining).toBeLessThan(0)
  })
})
