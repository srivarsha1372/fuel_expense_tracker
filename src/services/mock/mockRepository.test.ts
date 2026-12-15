/**
 * The demo repository must follow the same rules as the database, so the app
 * behaves the same in `npm run dev` without Supabase.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Repository } from '../repository'
import { RepositoryError, ValidationError } from '../repository'
import { createMockRepository } from './mockRepository'

let repo: Repository
let bikeId: string

/** The mock adds latency with setTimeout; fast-forward it. */
async function settle<T>(p: Promise<T>): Promise<T> {
  p.catch(() => {}) // the caller handles rejection; avoid an unhandled-rejection warning meanwhile
  await vi.advanceTimersByTimeAsync(1000)
  return p
}

const baseFill = {
  quantityLitres: 10,
  pricePerLitre: 100,
  isFullTank: true,
  missedPreviousFill: false,
  fuelType: 'petrol' as const,
  station: null,
  notes: null,
}

const addFill = (date: string, odometerKm: number, extra: Partial<typeof baseFill> = {}) =>
  settle(repo.createFuelEntry({ ...baseFill, ...extra, motorcycleId: bikeId, date, odometerKm }))

const list = async () =>
  (await settle(repo.listFuelEntries(bikeId))).sort((a, b) => a.odometerKm - b.odometerKm)

beforeEach(async () => {
  vi.useFakeTimers()
  repo = createMockRepository()
  const bike = await settle(
    repo.createMotorcycle({
      name: 'Test',
      make: 'Honda',
      model: 'Shine',
      year: 2024,
      registrationNumber: 'TS09ZZ0001',
      fuelTankCapacityLitres: 10.5,
      initialOdometerKm: 1000,
      colour: '',
      purchaseDate: null,
      isPrimary: false,
    }),
  )
  bikeId = bike.id
})

afterEach(() => {
  vi.useRealTimers()
})

describe('demo repository: fuel engine rules', () => {
  it('computes total_amount on create and on update', async () => {
    const created = await addFill('2026-01-01', 1200, { quantityLitres: 9.4, pricePerLitre: 102.86 })
    expect(created.totalAmount).toBe(966.88)
    const updated = await settle(
      repo.updateFuelEntry(created.id, { ...baseFill, date: '2026-01-01', odometerKm: 1200, quantityLitres: 8.5, pricePerLitre: 104.21 }),
    )
    expect(updated.totalAmount).toBe(885.79)
    expect(updated.id).toBe(created.id)
    expect(updated.motorcycleId).toBe(bikeId)
  })

  it('stores a retried create once', async () => {
    const id = crypto.randomUUID()
    const input = { ...baseFill, id, motorcycleId: bikeId, date: '2026-01-01', odometerKm: 1200 }
    await settle(repo.createFuelEntry(input))
    await settle(repo.createFuelEntry(input))
    expect(await list()).toHaveLength(1)
  })

  it('rejects a fill-up below the initial odometer', async () => {
    await expect(addFill('2026-01-01', 900)).rejects.toMatchObject({ name: 'ValidationError', field: 'odometerKm' })
  })

  it('validates an update against the other entries but not itself', async () => {
    await addFill('2026-01-01', 1200)
    const mid = await addFill('2026-01-10', 1500)
    await addFill('2026-01-20', 1800)

    // Unchanged odometer: fine.
    await settle(repo.updateFuelEntry(mid.id, { ...baseFill, date: '2026-01-10', odometerKm: 1500, quantityLitres: 7 }))
    // Past a later fill-up on the same date: rejected, nothing changed.
    await expect(settle(repo.updateFuelEntry(mid.id, { ...baseFill, date: '2026-01-10', odometerKm: 1900 }))).rejects.toBeInstanceOf(
      ValidationError,
    )
    expect((await list()).map((f) => [f.odometerKm, f.quantityLitres])).toEqual([
      [1200, 10],
      [1500, 7],
      [1800, 10],
    ])
  })

  it('reports a missing entry on update', async () => {
    await expect(settle(repo.updateFuelEntry('missing', { ...baseFill, date: '2026-01-01', odometerKm: 1200 }))).rejects.toBeInstanceOf(
      RepositoryError,
    )
  })

  it('moves a "missed fill-up" flag forward when its entry is deleted', async () => {
    await addFill('2026-01-01', 1200)
    const gap = await addFill('2026-01-10', 1500, { missedPreviousFill: true })
    await addFill('2026-01-20', 1800)
    await settle(repo.deleteFuelEntry(gap.id))
    expect((await list()).map((f) => [f.odometerKm, f.missedPreviousFill])).toEqual([
      [1200, false],
      [1800, true],
    ])
  })

  it('leaves other motorcycles alone when deleting', async () => {
    const others = (await settle(repo.listMotorcycles())).filter((m) => m.id !== bikeId)
    const before = await Promise.all(others.map((m) => settle(repo.listFuelEntries(m.id))))
    const gap = await addFill('2026-01-10', 1500, { missedPreviousFill: true })
    await settle(repo.deleteFuelEntry(gap.id))
    const after = await Promise.all(others.map((m) => settle(repo.listFuelEntries(m.id))))
    expect(after).toEqual(before)
  })

  it('blocks raising the bike’s initial odometer above a fill-up', async () => {
    await addFill('2026-01-01', 1200)
    const [bike] = (await settle(repo.listMotorcycles())).filter((m) => m.id === bikeId)
    const { id: _id, ...rest } = bike!
    void _id
    await expect(settle(repo.updateMotorcycle(bikeId, { ...rest, initialOdometerKm: 1300 }))).rejects.toMatchObject({
      field: 'initialOdometerKm',
    })
    await settle(repo.updateMotorcycle(bikeId, { ...rest, initialOdometerKm: 1200 }))
  })
})
