import { describe, expect, it } from 'vitest'
import { createMotorcycleFormSchema, normaliseRegistration, toMotorcycleFormValues, type MotorcycleFormInput } from './motorcycle-schema'

const schema = createMotorcycleFormSchema({ today: '2026-12-11' })
const valid: MotorcycleFormInput = {
  ...toMotorcycleFormValues(undefined, false),
  make: 'Royal Enfield',
  model: 'Classic 350',
  year: '2023',
  registrationNumber: 'ka01 mx  4821',
  fuelTankCapacityLitres: '13',
  initialOdometerKm: '8420',
}

describe('motorcycle form schema', () => {
  it('parses and normalises a valid motorcycle', () => {
    const r = schema.safeParse(valid)
    expect(r.success).toBe(true)
    if (r.success) {
      expect(r.data).toMatchObject({
        name: 'Classic 350', // defaults to the model
        registrationNumber: 'KA01 MX 4821',
        year: 2023,
        fuelTankCapacityLitres: 13,
        initialOdometerKm: 8420,
        purchaseDate: null,
      })
    }
  })

  it('defaults a blank odometer to zero', () => {
    const r = schema.safeParse({ ...valid, initialOdometerKm: '' })
    expect(r.success && r.data.initialOdometerKm).toBe(0)
  })

  it('rejects invalid values', () => {
    expect(schema.safeParse({ ...valid, make: ' ' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, year: '2028' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, fuelTankCapacityLitres: '0' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, registrationNumber: 'K1' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, purchaseDate: '2027-01-01' }).success).toBe(false)
    expect(schema.safeParse({ ...valid, initialOdometerKm: '12.5' }).success).toBe(false)
  })

  it('normalises registration spacing and case', () => {
    expect(normaliseRegistration(' 22 bh 1234  aa ')).toBe('22 BH 1234 AA')
  })
})
