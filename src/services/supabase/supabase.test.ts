import { describe, expect, it } from 'vitest'
import { RepositoryError, ValidationError } from '../repository'
import { assertPublicKey, ConfigError, readSupabaseConfig } from './config'
import { isPrimaryKeyConflict, mapDbError } from './errors'
import { fromFuelEntry, fromFuelEntryUpdate, fromMotorcycle, toFuelEntry, toMotorcycle } from './mappers'
import type { FuelEntryRow, MotorcycleRow } from './database.types'

const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jwt = (payload: object) => `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.signature`

describe('browser key guard', () => {
  it('accepts publishable and anon keys', () => {
    expect(() => assertPublicKey('sb_publishable_abc123')).not.toThrow()
    expect(() => assertPublicKey(jwt({ role: 'anon', iss: 'supabase' }))).not.toThrow()
  })

  it('rejects service-role and secret keys', () => {
    expect(() => assertPublicKey(jwt({ role: 'service_role' }))).toThrow(ConfigError)
    expect(() => assertPublicKey('sb_secret_abc123')).toThrow(/secret key/)
  })

  it('rejects unrecognised keys', () => {
    expect(() => assertPublicKey('not-a-key')).toThrow(ConfigError)
  })

  it('reads config and treats an empty environment as unconfigured', () => {
    expect(readSupabaseConfig({})).toBeNull()
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' }),
    ).toEqual({ url: 'https://abc.supabase.co', key: 'sb_publishable_x' })
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: jwt({ role: 'anon' }) })?.url).toBe(
      'https://abc.supabase.co',
    )
  })

  it('refuses half or unsafe configuration', () => {
    expect(() => readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co' })).toThrow(ConfigError)
    expect(() => readSupabaseConfig({ VITE_SUPABASE_URL: 'http://abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' })).toThrow(/https/)
    expect(() =>
      readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: jwt({ role: 'service_role' }) }),
    ).toThrow(/anon key/)
  })
})

describe('database error mapping', () => {
  it('maps the duplicate odometer constraint to the odometer field', () => {
    const e = mapDbError({ code: '23505', message: 'duplicate key value violates unique constraint "fuel_entries_motorcycle_odometer_key"' }, true)
    expect(e).toBeInstanceOf(ValidationError)
    expect((e as ValidationError).field).toBe('odometerKm')
  })

  it('maps duplicate registrations and odometer ordering', () => {
    const reg = mapDbError({ code: '23505', message: 'violates unique constraint "motorcycles_user_registration_key"' }, true)
    expect((reg as ValidationError).field).toBe('registrationNumber')
    const order = mapDbError({ code: 'P0001', message: 'Odometer 1500 km conflicts…', hint: 'odometer_order' }, true)
    expect((order as ValidationError).field).toBe('odometerKm')
  })

  it('maps the Phase 3 odometer rules to the right form fields', () => {
    const below = mapDbError({ code: 'P0001', message: 'Odometer 900 km is below…', hint: 'odometer_below_initial' }, true)
    expect(below).toBeInstanceOf(ValidationError)
    expect((below as ValidationError).field).toBe('odometerKm')
    const initial = mapDbError({ code: 'P0001', message: 'Initial odometer…', hint: 'initial_odometer_above_fill' }, true)
    expect((initial as ValidationError).field).toBe('initialOdometerKm')
  })

  it('treats ownership failures as not-found/permission without leaking details', () => {
    expect(mapDbError({ code: '23503', message: 'fuel_entries_motorcycle_owner_fkey' }, true).message).not.toMatch(/fkey/)
    expect(mapDbError({ code: '42501', message: 'new row violates row-level security policy' }, true)).toBeInstanceOf(RepositoryError)
  })

  it('reports offline and unknown failures as retryable', () => {
    const offline = mapDbError({ code: '23505', message: 'x' }, false) as RepositoryError
    expect(offline.retryable).toBe(true)
    expect(offline.message).toMatch(/offline/)
    expect((mapDbError({ message: 'boom' }, true) as RepositoryError).retryable).toBe(true)
  })

  it('recognises primary-key conflicts from retried inserts', () => {
    expect(isPrimaryKeyConflict({ code: '23505', message: 'duplicate key value violates unique constraint "fuel_entries_pkey"' })).toBe(true)
    expect(isPrimaryKeyConflict({ code: '23505', message: 'unique constraint "fuel_entries_motorcycle_odometer_key"' })).toBe(false)
  })
})

describe('row mappers', () => {
  const ts = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }

  it('round-trips a motorcycle and never sends user_id', () => {
    const row: MotorcycleRow = {
      ...ts,
      id: 'm1',
      user_id: 'u1',
      name: 'Classic',
      make: 'Royal Enfield',
      model: 'Classic 350',
      year: 2023,
      registration_number: 'KA 01 MX 4821',
      fuel_tank_capacity_litres: 13,
      initial_odometer_km: 8420,
      colour: null,
      purchase_date: '2023-04-18',
      is_primary: true,
    }
    const bike = toMotorcycle(row)
    expect(bike).toMatchObject({ id: 'm1', registrationNumber: 'KA 01 MX 4821', colour: '', isPrimary: true })
    const insert = fromMotorcycle({ ...bike, id: undefined })
    expect(insert).not.toHaveProperty('user_id')
    expect(insert).not.toHaveProperty('id')
    expect(insert.colour).toBeNull()
  })

  it('parses numeric strings and never sends total_amount', () => {
    const row = {
      ...ts,
      id: 'f1',
      user_id: 'u1',
      motorcycle_id: 'm1',
      filled_on: '2026-01-02',
      odometer_km: '12000.0',
      quantity_litres: '9.400',
      price_per_litre: '102.86',
      total_amount: '966.88',
      is_full_tank: true,
      missed_previous_fill: false,
      fuel_type: 'petrol',
      station: null,
      notes: null,
    } as unknown as FuelEntryRow
    const entry = toFuelEntry(row)
    expect(entry.quantityLitres).toBe(9.4)
    expect(entry.totalAmount).toBe(966.88)
    const insert = fromFuelEntry({ ...entry, id: 'client-id' })
    expect(insert).not.toHaveProperty('total_amount')
    expect(insert).not.toHaveProperty('user_id')
    expect(insert.id).toBe('client-id')
  })

  it('builds an update that cannot move the fill-up, set its owner or write its total', () => {
    const update = fromFuelEntryUpdate({
      date: '2026-01-03',
      odometerKm: 12100,
      quantityLitres: 8.25,
      pricePerLitre: 104.1,
      isFullTank: false,
      missedPreviousFill: true,
      fuelType: 'premium_petrol',
      station: null,
      notes: 'fixed',
    })
    expect(update).toEqual({
      filled_on: '2026-01-03',
      odometer_km: 12100,
      quantity_litres: 8.25,
      price_per_litre: 104.1,
      is_full_tank: false,
      missed_previous_fill: true,
      fuel_type: 'premium_petrol',
      station: null,
      notes: 'fixed',
    })
    for (const key of ['id', 'user_id', 'motorcycle_id', 'total_amount']) expect(update).not.toHaveProperty(key)
  })
})
