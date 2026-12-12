/**
 * Live ownership-isolation test against a real Supabase project, through the
 * same API path the app uses (PostgREST + RLS, publishable key only).
 *
 * Skipped unless these are set (use a staging project and two throwaway accounts):
 *   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY),
 *   TEST_USER_A_EMAIL, TEST_USER_A_PASSWORD, TEST_USER_B_EMAIL, TEST_USER_B_PASSWORD
 * Run with: npm run test:remote
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../src/services/supabase/database.types'

const env = process.env
const url = env.SUPABASE_URL
const key = env.SUPABASE_PUBLISHABLE_KEY ?? env.SUPABASE_ANON_KEY
const configured = !!(url && key && env.TEST_USER_A_EMAIL && env.TEST_USER_A_PASSWORD && env.TEST_USER_B_EMAIL && env.TEST_USER_B_PASSWORD)

type Client = SupabaseClient<Database>
const client = (): Client =>
  createClient<Database>(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } })

describe.skipIf(!configured)('remote ownership isolation (live Supabase)', () => {
  const a = configured ? client() : (null as unknown as Client)
  const b = configured ? client() : (null as unknown as Client)
  const anon = configured ? client() : (null as unknown as Client)
  const tag = `RLS${Date.now().toString(36).toUpperCase()}`
  let bikeId = ''
  let fuelId = ''

  beforeAll(async () => {
    const ra = await a.auth.signInWithPassword({ email: env.TEST_USER_A_EMAIL!, password: env.TEST_USER_A_PASSWORD! })
    const rb = await b.auth.signInWithPassword({ email: env.TEST_USER_B_EMAIL!, password: env.TEST_USER_B_PASSWORD! })
    if (ra.error || rb.error) throw new Error(`Sign-in failed: ${ra.error?.message ?? rb.error?.message}`)

    const bike = await a
      .from('motorcycles')
      .insert({ name: tag, make: 'Test', model: 'Isolation', year: 2024, registration_number: tag, fuel_tank_capacity_litres: 12 })
      .select('id')
      .single()
    if (bike.error) throw new Error(bike.error.message)
    bikeId = bike.data.id

    const fuel = await a
      .from('fuel_entries')
      .insert({ motorcycle_id: bikeId, filled_on: '2026-01-01', odometer_km: 100, quantity_litres: 5, price_per_litre: 100 })
      .select('id, total_amount')
      .single()
    if (fuel.error) throw new Error(fuel.error.message)
    fuelId = fuel.data.id
    expect(Number(fuel.data.total_amount)).toBe(500)
  }, 30_000)

  afterAll(async () => {
    if (bikeId) await a.from('motorcycles').delete().eq('id', bikeId)
    await Promise.all([a.auth.signOut(), b.auth.signOut()])
  })

  it('other users cannot read the rows', async () => {
    const bikes = await b.from('motorcycles').select('id').eq('id', bikeId)
    const fuel = await b.from('fuel_entries').select('id').eq('id', fuelId)
    expect(bikes.error).toBeNull()
    expect(bikes.data).toEqual([])
    expect(fuel.data).toEqual([])
  })

  it('other users cannot update or delete the rows', async () => {
    const upd = await b.from('motorcycles').update({ name: 'Hacked' }).eq('id', bikeId).select('id')
    const del = await b.from('fuel_entries').delete().eq('id', fuelId).select('id')
    expect(upd.data ?? []).toEqual([])
    expect(del.data ?? []).toEqual([])
    const still = await a.from('motorcycles').select('name').eq('id', bikeId).single()
    expect(still.data?.name).toBe(tag)
  })

  it('other users cannot attach records to the motorcycle', async () => {
    const res = await b
      .from('fuel_entries')
      .insert({ motorcycle_id: bikeId, filled_on: '2026-01-02', odometer_km: 200, quantity_litres: 5, price_per_litre: 100 })
    expect(res.error?.code).toBe('23503')
  })

  it('anonymous clients get no data', async () => {
    const res = await anon.from('motorcycles').select('id')
    expect(res.data ?? []).toEqual([])
    expect(res.error).not.toBeNull()
  })
})
