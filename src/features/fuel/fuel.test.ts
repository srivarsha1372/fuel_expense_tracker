import { describe, expect, it } from 'vitest'
import type { FuelEntry } from '@/types/domain'
import { createFuelFormSchema, type FuelFormInput } from './schema'
import { checkFuelEntryAgainstHistory } from './logic'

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
  it('rejects more fuel than the tank holds', () => {
    const r = schema.safeParse({ ...base, quantity: '25' })
    expect(r.success).toBe(false)
  })
  it('rejects future dates, fractional odometer and bad numbers', () => {
    expect(schema.safeParse({ ...base, date: '2026-06-16' }).success).toBe(false)
    expect(schema.safeParse({ ...base, odometerKm: '12450.5' }).success).toBe(false)
    expect(schema.safeParse({ ...base, pricePerLitre: 'abc' }).success).toBe(false)
  })
})

describe('history checks', () => {
  const existing = {
    id: 'a',
    motorcycleId: 'm',
    date: '2026-06-01',
    odometerKm: 12000,
    quantityLitres: 9,
    pricePerLitre: 102,
    totalAmount: 918,
    isFullTank: true,
    missedPreviousFill: false,
    fuelType: 'petrol',
    station: null,
    notes: null,
    createdAt: '',
  } satisfies FuelEntry

  it('detects duplicates', () => {
    expect(checkFuelEntryAgainstHistory({ date: '2026-06-01', odometerKm: 12000, quantityLitres: 9 }, [existing])?.message).toMatch(/already/)
  })
  it('rejects an odometer lower than an earlier fill-up', () => {
    expect(checkFuelEntryAgainstHistory({ date: '2026-06-05', odometerKm: 11900, quantityLitres: 5 }, [existing])).not.toBeNull()
  })
  it('accepts a valid next fill-up', () => {
    expect(checkFuelEntryAgainstHistory({ date: '2026-06-05', odometerKm: 12300, quantityLitres: 5 }, [existing])).toBeNull()
  })
})
