import type { Expense, ExpenseCategory, FuelEntry, MaintenanceReminder, Motorcycle } from '@/types/domain'
import { EXPENSE_CATEGORIES } from '@/types/domain'
import type { FuelEntryUpdate, NewExpense, NewFuelEntry, NewMotorcycle } from '../repository'
import type { Database, ExpenseRow, FuelEntryRow, MaintenanceReminderRow, MotorcycleRow } from './database.types'

type Insert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert']

/** PostgREST serialises numeric as JSON numbers, but tolerate strings defensively. */
const num = (v: number | string): number => (typeof v === 'number' ? v : Number(v))
const numOrNull = (v: number | string | null): number | null => (v === null ? null : num(v))

export const toMotorcycle = (r: MotorcycleRow): Motorcycle => ({
  id: r.id,
  name: r.name,
  make: r.make,
  model: r.model,
  year: r.year,
  registrationNumber: r.registration_number,
  fuelTankCapacityLitres: num(r.fuel_tank_capacity_litres),
  initialOdometerKm: num(r.initial_odometer_km),
  colour: r.colour ?? '',
  purchaseDate: r.purchase_date,
  isPrimary: r.is_primary,
})

export const fromMotorcycle = (m: NewMotorcycle): Insert<'motorcycles'> => ({
  ...(m.id ? { id: m.id } : {}),
  name: m.name,
  make: m.make,
  model: m.model,
  year: m.year,
  registration_number: m.registrationNumber,
  fuel_tank_capacity_litres: m.fuelTankCapacityLitres,
  initial_odometer_km: m.initialOdometerKm,
  colour: m.colour.trim() || null,
  purchase_date: m.purchaseDate,
  is_primary: m.isPrimary,
})

export const toFuelEntry = (r: FuelEntryRow): FuelEntry => ({
  id: r.id,
  motorcycleId: r.motorcycle_id,
  date: r.filled_on,
  odometerKm: num(r.odometer_km),
  quantityLitres: num(r.quantity_litres),
  pricePerLitre: num(r.price_per_litre),
  totalAmount: num(r.total_amount),
  isFullTank: r.is_full_tank,
  missedPreviousFill: r.missed_previous_fill,
  fuelType: r.fuel_type,
  station: r.station,
  notes: r.notes,
  createdAt: r.created_at,
})

/** total_amount is never sent: the database computes it. user_id comes from the JWT. */
export const fromFuelEntry = (f: NewFuelEntry): Insert<'fuel_entries'> => ({
  ...(f.id ? { id: f.id } : {}),
  motorcycle_id: f.motorcycleId,
  filled_on: f.date,
  odometer_km: f.odometerKm,
  quantity_litres: f.quantityLitres,
  price_per_litre: f.pricePerLitre,
  is_full_tank: f.isFullTank,
  missed_previous_fill: f.missedPreviousFill,
  fuel_type: f.fuelType,
  station: f.station,
  notes: f.notes,
})

/** Update payload: never moves the row to another motorcycle, never sends total_amount or user_id. */
export const fromFuelEntryUpdate = (f: FuelEntryUpdate): Database['public']['Tables']['fuel_entries']['Update'] => ({
  filled_on: f.date,
  odometer_km: f.odometerKm,
  quantity_litres: f.quantityLitres,
  price_per_litre: f.pricePerLitre,
  is_full_tank: f.isFullTank,
  missed_previous_fill: f.missedPreviousFill,
  fuel_type: f.fuelType,
  station: f.station,
  notes: f.notes,
})

const toCategory = (c: string): ExpenseCategory =>
  (EXPENSE_CATEGORIES as readonly string[]).includes(c) ? (c as ExpenseCategory) : 'other'

export const toExpense = (r: ExpenseRow): Expense => ({
  id: r.id,
  motorcycleId: r.motorcycle_id,
  date: r.spent_on,
  category: toCategory(r.category),
  title: r.title,
  amount: num(r.amount),
  odometerKm: numOrNull(r.odometer_km),
  vendor: r.vendor,
  notes: r.notes,
  createdAt: r.created_at,
})

export const fromExpense = (e: NewExpense): Insert<'expenses'> => ({
  ...(e.id ? { id: e.id } : {}),
  motorcycle_id: e.motorcycleId,
  spent_on: e.date,
  category: e.category,
  title: e.title,
  amount: e.amount,
  odometer_km: e.odometerKm,
  vendor: e.vendor,
  notes: e.notes,
})

export const toReminder = (r: MaintenanceReminderRow): MaintenanceReminder => ({
  id: r.id,
  motorcycleId: r.motorcycle_id,
  title: r.title,
  intervalKm: numOrNull(r.interval_km),
  intervalMonths: r.interval_months,
  lastDoneDate: r.last_done_on,
  lastDoneOdometerKm: num(r.last_done_odometer_km),
})
