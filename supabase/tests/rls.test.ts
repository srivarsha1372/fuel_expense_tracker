import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PGlite, Transaction } from '@electric-sql/pglite'
import { as, createTestDatabase, createUser, expectPgError } from './harness'

const ALICE = '00000000-0000-4000-8000-00000000000a'
const BOB = '00000000-0000-4000-8000-00000000000b'
const alice = { role: 'authenticated', userId: ALICE } as const
const bob = { role: 'authenticated', userId: BOB } as const

let db: PGlite

const insertBike = (tx: Transaction, values: Partial<Record<string, unknown>> = {}) =>
  tx.query<{ id: string; user_id: string; is_primary: boolean }>(
    `insert into motorcycles (name, make, model, year, registration_number, fuel_tank_capacity_litres, initial_odometer_km, is_primary)
     values ($1, 'Royal Enfield', 'Classic 350', 2023, $2, 13, 1000, $3)
     returning id, user_id, is_primary`,
    [values.name ?? 'Classic', values.reg ?? `KA01AB${Math.floor(Math.random() * 9000 + 1000)}`, values.isPrimary ?? false],
  )

const insertFuel = (tx: Transaction, motorcycleId: string, filledOn: string, odometer: number, litres = 10, extra = '') =>
  tx.query<{ id: string; total_amount: string }>(
    `insert into fuel_entries (motorcycle_id, filled_on, odometer_km, quantity_litres, price_per_litre ${extra ? ', user_id' : ''})
     values ($1, $2, $3, $4, 102.86 ${extra ? `, '${extra}'` : ''})
     returning id, total_amount`,
    [motorcycleId, filledOn, odometer, litres],
  )

beforeAll(async () => {
  db = await createTestDatabase()
  await createUser(db, ALICE, 'alice@example.com')
  await createUser(db, BOB, 'bob@example.com')
}, 60_000)

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  // Superuser cleanup between tests.
  await db.exec('truncate motorcycles cascade')
})

describe('schema hardening', () => {
  it('enables RLS on every public table', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
        where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    )
    expect(rows.map((r) => r.relname)).toEqual(['expenses', 'fuel_entries', 'maintenance_reminders', 'motorcycles'])
    expect(rows.every((r) => r.relrowsecurity)).toBe(true)
  })

  it('uses numeric types for money and measurements', async () => {
    const { rows } = await db.query<{ column_name: string; data_type: string }>(
      `select column_name, data_type from information_schema.columns
        where table_schema = 'public'
          and column_name in ('odometer_km','quantity_litres','price_per_litre','total_amount','amount','fuel_tank_capacity_litres','initial_odometer_km')`,
    )
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.data_type === 'numeric')).toBe(true)
  })

  it('gives the anon role no access to any table', async () => {
    for (const table of ['motorcycles', 'fuel_entries', 'expenses', 'maintenance_reminders']) {
      const err = await expectPgError(as(db, { role: 'anon' }, (tx) => tx.query(`select * from ${table}`)))
      expect(err.code).toBe('42501') // insufficient_privilege
    }
  })

  it('does not expose trigger helpers as callable RPCs', async () => {
    const err = await expectPgError(as(db, alice, (tx) => tx.query('select public.set_updated_at()')))
    expect(err.code).toBe('42501')
  })
})

describe('ownership isolation', () => {
  it('stamps user_id from the JWT and hides rows from other users', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    expect(bike!.user_id).toBe(ALICE)
    await as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-01', 1000))

    const bobBikes = await as(db, bob, (tx) => tx.query('select * from motorcycles'))
    const bobFuel = await as(db, bob, (tx) => tx.query('select * from fuel_entries'))
    expect(bobBikes.rows).toHaveLength(0)
    expect(bobFuel.rows).toHaveLength(0)

    const aliceBikes = await as(db, alice, (tx) => tx.query('select * from motorcycles'))
    expect(aliceBikes.rows).toHaveLength(1)
  })

  it('prevents creating rows on behalf of another user', async () => {
    const err = await expectPgError(
      as(db, bob, (tx) =>
        tx.query(
          `insert into motorcycles (user_id, name, make, model, year, registration_number, fuel_tank_capacity_litres)
           values ($1, 'Sneaky', 'Bajaj', 'Pulsar', 2021, 'KA05XX0001', 12)`,
          [ALICE],
        ),
      ),
    )
    expect(err.code).toBe('42501') // new row violates row-level security policy
  })

  it('prevents attaching records to a motorcycle owned by someone else', async () => {
    const [aliceBike] = (await as(db, alice, (tx) => insertBike(tx))).rows

    // Bob's row would carry his own user_id, so the composite FK finds no (bike, Bob) pair.
    const fuelErr = await expectPgError(as(db, bob, (tx) => insertFuel(tx, aliceBike!.id, '2026-01-02', 2000)))
    expect(fuelErr.code).toBe('23503') // foreign_key_violation

    const expenseErr = await expectPgError(
      as(db, bob, (tx) =>
        tx.query(
          `insert into expenses (motorcycle_id, spent_on, category, title, amount) values ($1, '2026-01-02', 'service', 'Oil', 500)`,
          [aliceBike!.id],
        ),
      ),
    )
    expect(expenseErr.code).toBe('23503')

    // Claiming Alice as the owner instead is blocked by RLS.
    const spoofErr = await expectPgError(as(db, bob, (tx) => insertFuel(tx, aliceBike!.id, '2026-01-02', 2000, 10, ALICE)))
    expect(spoofErr.code).toBe('42501')
  })

  it('makes other users rows invisible to update and delete', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx, { name: 'Original' }))).rows
    const [fuel] = (await as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-01', 1000))).rows

    const upd = await as(db, bob, (tx) => tx.query(`update motorcycles set name = 'Hacked' where id = $1`, [bike!.id]))
    const delFuel = await as(db, bob, (tx) => tx.query('delete from fuel_entries where id = $1', [fuel!.id]))
    const delBike = await as(db, bob, (tx) => tx.query('delete from motorcycles where id = $1', [bike!.id]))
    expect(upd.affectedRows).toBe(0)
    expect(delFuel.affectedRows).toBe(0)
    expect(delBike.affectedRows).toBe(0)

    const after = await as(db, alice, (tx) => tx.query<{ name: string }>('select name from motorcycles where id = $1', [bike!.id]))
    expect(after.rows[0]!.name).toBe('Original')
    const fuelAfter = await as(db, alice, (tx) => tx.query('select id from fuel_entries'))
    expect(fuelAfter.rows).toHaveLength(1)
  })

  it('prevents handing an owned row over to another user', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    const err = await expectPgError(as(db, alice, (tx) => tx.query('update motorcycles set user_id = $1 where id = $2', [BOB, bike!.id])))
    expect(err.code).toBe('42501')
  })

  it('prevents moving a fill-up onto another user\'s motorcycle', async () => {
    const [aliceBike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    const [bobBike] = (await as(db, bob, (tx) => insertBike(tx))).rows
    const [fuel] = (await as(db, alice, (tx) => insertFuel(tx, aliceBike!.id, '2026-01-01', 1000))).rows
    const err = await expectPgError(
      as(db, alice, (tx) => tx.query('update fuel_entries set motorcycle_id = $1 where id = $2', [bobBike!.id, fuel!.id])),
    )
    expect(err.code).toBe('23503')
  })

  it('keeps primary-motorcycle rules scoped to the owner', async () => {
    const [a1] = (await as(db, alice, (tx) => insertBike(tx, { isPrimary: true }))).rows
    const [b1] = (await as(db, bob, (tx) => insertBike(tx, { isPrimary: true }))).rows
    // Alice choosing a new primary must not demote Bob's.
    await as(db, alice, (tx) => insertBike(tx, { isPrimary: true }))
    const bobPrimary = await db.query<{ is_primary: boolean }>('select is_primary from motorcycles where id = $1', [b1!.id])
    const alicePrimary = await db.query<{ is_primary: boolean }>('select is_primary from motorcycles where id = $1', [a1!.id])
    expect(bobPrimary.rows[0]!.is_primary).toBe(true)
    expect(alicePrimary.rows[0]!.is_primary).toBe(false)
  })

  it('cascades deletes only within the owner\'s data', async () => {
    const [aliceBike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    const [bobBike] = (await as(db, bob, (tx) => insertBike(tx))).rows
    await as(db, alice, (tx) => insertFuel(tx, aliceBike!.id, '2026-01-01', 1000))
    await as(db, bob, (tx) => insertFuel(tx, bobBike!.id, '2026-01-01', 1000))
    await as(db, alice, (tx) => tx.query('delete from motorcycles where id = $1', [aliceBike!.id]))
    const { rows } = await db.query<{ user_id: string }>('select user_id from fuel_entries')
    expect(rows.map((r) => r.user_id)).toEqual([BOB])
  })
})

describe('business rules enforced by the database', () => {
  it('computes total_amount = quantity * price, rounded to paise', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    const [fuel] = (await as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-01', 1000, 9.4))).rows
    expect(Number(fuel!.total_amount)).toBe(966.88) // 9.4 * 102.86 = 966.884
  })

  it('rejects writing total_amount directly', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    const err = await expectPgError(
      as(db, alice, (tx) =>
        tx.query(
          `insert into fuel_entries (motorcycle_id, filled_on, odometer_km, quantity_litres, price_per_litre, total_amount)
           values ($1, '2026-01-01', 1000, 5, 100, 1)`,
          [bike!.id],
        ),
      ),
    )
    expect(err.code).toBe('428C9') // generated_always
  })

  it('rejects a duplicate odometer reading on the same motorcycle', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    await as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-01', 1000))
    const err = await expectPgError(as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-01', 1000)))
    expect(err.code).toBe('23505')
  })

  it('rejects an odometer reading that goes backwards in time', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    await as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-10', 2000))
    const later = await expectPgError(as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-15', 1500)))
    const earlier = await expectPgError(as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-05', 2500)))
    expect(later.code).toBe('P0001')
    expect(earlier.code).toBe('P0001')
    // A consistent back-dated entry is fine.
    await as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-05', 1500))
  })

  it('odometer ordering ignores other users\' motorcycles', async () => {
    const [aliceBike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    const [bobBike] = (await as(db, bob, (tx) => insertBike(tx))).rows
    await as(db, alice, (tx) => insertFuel(tx, aliceBike!.id, '2026-01-10', 9000))
    await as(db, bob, (tx) => insertFuel(tx, bobBike!.id, '2026-01-15', 100))
  })

  it('keeps exactly one primary motorcycle and promotes another on delete', async () => {
    const [first] = (await as(db, alice, (tx) => insertBike(tx, { isPrimary: true }))).rows
    const [second] = (await as(db, alice, (tx) => insertBike(tx, { isPrimary: true }))).rows
    const primaries = async () =>
      (await as(db, alice, (tx) => tx.query<{ id: string }>('select id from motorcycles where is_primary'))).rows.map((r) => r.id)
    expect(await primaries()).toEqual([second!.id])
    await as(db, alice, (tx) => tx.query('delete from motorcycles where id = $1', [second!.id]))
    expect(await primaries()).toEqual([first!.id])
  })

  it('rejects the same registration twice for one user, ignoring spacing and case', async () => {
    await as(db, alice, (tx) => insertBike(tx, { reg: 'KA 01 MX 4821' }))
    const err = await expectPgError(as(db, alice, (tx) => insertBike(tx, { reg: 'ka01-mx4821' })))
    expect(err.code).toBe('23505')
    // A different user may register the same plate (e.g. after a sale).
    await as(db, bob, (tx) => insertBike(tx, { reg: 'KA01MX4821' }))
  })

  it('enforces value checks', async () => {
    const [bike] = (await as(db, alice, (tx) => insertBike(tx))).rows
    const err = await expectPgError(as(db, alice, (tx) => insertFuel(tx, bike!.id, '2026-01-01', 1000, -2)))
    expect(err.code).toBe('23514')
  })
})
