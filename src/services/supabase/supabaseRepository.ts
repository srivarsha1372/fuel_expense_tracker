import type { PostgrestError } from '@supabase/supabase-js'
import type { Repository } from '../repository'
import { RepositoryError } from '../repository'
import type { FuelLogSupabaseClient } from './client'
import type { ExpenseRow, FuelEntryRow, MotorcycleRow } from './database.types'
import { isPrimaryKeyConflict, mapDbError } from './errors'
import {
  fromExpense,
  fromFuelEntry,
  fromFuelEntryUpdate,
  fromMotorcycle,
  toExpense,
  toFuelEntry,
  toMotorcycle,
  toReminder,
} from './mappers'

type Result<T> = { data: T | null; error: PostgrestError | null }

function unwrap<T>({ data, error }: Result<T>): T {
  if (error) throw mapDbError(error)
  if (data === null) throw new RepositoryError('No data returned from the server.', { retryable: true })
  return data
}

/**
 * Supabase-backed repository. Ownership is enforced by RLS and composite
 * foreign keys in the database; user_id is never sent from the client (it
 * defaults to auth.uid()), so a tampered client cannot write as another user.
 */
export function createSupabaseRepository(supabase: FuelLogSupabaseClient): Repository {
  /**
   * Inserts with a client-generated id. If the same id was already stored
   * (a retried submission), returns the existing row instead of failing.
   */
  async function idempotentInsert<Row>(
    insert: () => PromiseLike<Result<Row>>,
    fetchExisting: () => PromiseLike<Result<Row>>,
  ): Promise<Row> {
    const res = await insert()
    if (res.error && isPrimaryKeyConflict(res.error)) return unwrap(await fetchExisting())
    return unwrap(res)
  }

  async function deleteOwned(table: 'motorcycles' | 'fuel_entries' | 'expenses', id: string) {
    const res = await supabase.from(table).delete().eq('id', id).select('id')
    const rows = unwrap(res)
    // RLS hides other users' rows, so "0 rows deleted" also covers "not yours".
    if (rows.length === 0) throw new RepositoryError('That record could not be found.')
  }

  return {
    async listMotorcycles() {
      const rows = unwrap(
        await supabase.from('motorcycles').select('*').order('is_primary', { ascending: false }).order('created_at'),
      )
      return rows.map(toMotorcycle)
    },

    async createMotorcycle(input) {
      const row = await idempotentInsert<MotorcycleRow>(
        () => supabase.from('motorcycles').insert(fromMotorcycle(input)).select('*').single(),
        () => supabase.from('motorcycles').select('*').eq('id', input.id ?? '').single(),
      )
      return toMotorcycle(row)
    },

    async updateMotorcycle(id, input) {
      const { id: _ignored, ...values } = fromMotorcycle(input)
      void _ignored
      const res = await supabase.from('motorcycles').update(values).eq('id', id).select('*').maybeSingle()
      if (res.error) throw mapDbError(res.error)
      // RLS makes another user's motorcycle look like a missing one.
      if (!res.data) throw new RepositoryError('That motorcycle could not be found.')
      return toMotorcycle(res.data)
    },

    deleteMotorcycle: (id) => deleteOwned('motorcycles', id),

    async listFuelEntries(motorcycleId) {
      const rows = unwrap(
        await supabase
          .from('fuel_entries')
          .select('*')
          .eq('motorcycle_id', motorcycleId)
          .order('filled_on', { ascending: false })
          .order('odometer_km', { ascending: false }),
      )
      return rows.map(toFuelEntry)
    },

    async createFuelEntry(input) {
      const row = await idempotentInsert<FuelEntryRow>(
        () => supabase.from('fuel_entries').insert(fromFuelEntry(input)).select('*').single(),
        () => supabase.from('fuel_entries').select('*').eq('id', input.id ?? '').single(),
      )
      return toFuelEntry(row)
    },

    async updateFuelEntry(id, input) {
      const res = await supabase.from('fuel_entries').update(fromFuelEntryUpdate(input)).eq('id', id).select('*').maybeSingle()
      if (res.error) throw mapDbError(res.error)
      // RLS makes another user's fill-up look like a missing one.
      if (!res.data) throw new RepositoryError('That fill-up could not be found. It may have been deleted.')
      return toFuelEntry(res.data)
    },

    // The database moves a "missed fill-up" flag to the next entry (fuel_entries_carry_gap_on_delete).
    deleteFuelEntry: (id) => deleteOwned('fuel_entries', id),

    async listExpenses(motorcycleId) {
      const rows = unwrap(
        await supabase
          .from('expenses')
          .select('*')
          .eq('motorcycle_id', motorcycleId)
          .order('spent_on', { ascending: false })
          .order('created_at', { ascending: false }),
      )
      return rows.map(toExpense)
    },

    async createExpense(input) {
      const row = await idempotentInsert<ExpenseRow>(
        () => supabase.from('expenses').insert(fromExpense(input)).select('*').single(),
        () => supabase.from('expenses').select('*').eq('id', input.id ?? '').single(),
      )
      return toExpense(row)
    },

    deleteExpense: (id) => deleteOwned('expenses', id),

    async listReminders(motorcycleId) {
      const rows = unwrap(
        await supabase.from('maintenance_reminders').select('*').eq('motorcycle_id', motorcycleId).order('title'),
      )
      return rows.map(toReminder)
    },
  }
}
