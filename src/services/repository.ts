import type { Expense, FuelEntry, MaintenanceReminder, Motorcycle } from '@/types/domain'

/**
 * Create inputs. `id` may be supplied by the client so a retried submission is
 * idempotent (the same id can only be stored once).
 */
export type NewFuelEntry = Omit<FuelEntry, 'id' | 'createdAt' | 'totalAmount'> & { id?: string }
/** Editable fields of a fill-up. It can't be moved to another motorcycle; totalAmount is always recomputed. */
export type FuelEntryUpdate = Omit<NewFuelEntry, 'id' | 'motorcycleId'>
export type NewExpense = Omit<Expense, 'id' | 'createdAt'> & { id?: string }
export type NewMotorcycle = Omit<Motorcycle, 'id'> & { id?: string }
export type MotorcycleUpdate = Omit<Motorcycle, 'id'>

/** Business-rule violation; message is user-facing, `field` points at the form input. */
export class ValidationError extends Error {
  readonly field?: string
  constructor(message: string, field?: string) {
    super(message)
    this.name = 'ValidationError'
    this.field = field
  }
}

/** Any other data-layer failure (network, permissions, server). Message is user-facing. */
export class RepositoryError extends Error {
  readonly retryable: boolean
  constructor(message: string, options: { retryable?: boolean; cause?: unknown } = {}) {
    super(message, { cause: options.cause })
    this.name = 'RepositoryError'
    this.retryable = options.retryable ?? false
  }
}

/**
 * Data-access contract used by every feature. Implementations: Supabase
 * (production) and an in-memory demo used only in development without config.
 * Implementations must scope every read and write to the signed-in user.
 */
export interface Repository {
  listMotorcycles(): Promise<Motorcycle[]>
  createMotorcycle(input: NewMotorcycle): Promise<Motorcycle>
  updateMotorcycle(id: string, input: MotorcycleUpdate): Promise<Motorcycle>
  deleteMotorcycle(id: string): Promise<void>

  listFuelEntries(motorcycleId: string): Promise<FuelEntry[]>
  createFuelEntry(input: NewFuelEntry): Promise<FuelEntry>
  updateFuelEntry(id: string, input: FuelEntryUpdate): Promise<FuelEntry>
  /** If the deleted fill-up was flagged as following a missed fill-up, the flag moves to the next one. */
  deleteFuelEntry(id: string): Promise<void>

  listExpenses(motorcycleId: string): Promise<Expense[]>
  createExpense(input: NewExpense): Promise<Expense>
  deleteExpense(id: string): Promise<void>

  listReminders(motorcycleId: string): Promise<MaintenanceReminder[]>
}
