/** Domain models. Shapes mirror the planned Supabase tables (snake_case mapping lives in the service layer). */

export type ID = string

export interface Motorcycle {
  id: ID
  name: string
  make: string
  model: string
  year: number
  registrationNumber: string
  fuelTankCapacityLitres: number
  /** Odometer reading when the bike was added to FuelLog. */
  initialOdometerKm: number
  colour: string
  purchaseDate: string | null
  isPrimary: boolean
}

export type FuelType = 'petrol' | 'premium_petrol'

export interface FuelEntry {
  id: ID
  motorcycleId: ID
  /** ISO date (yyyy-mm-dd). */
  date: string
  odometerKm: number
  quantityLitres: number
  pricePerLitre: number
  /** Always quantityLitres * pricePerLitre, rounded to paise. */
  totalAmount: number
  isFullTank: boolean
  /**
   * True when a previous fill-up was not logged. Breaks the full-tank chain so
   * mileage is never computed across unknown fuel.
   */
  missedPreviousFill: boolean
  fuelType: FuelType
  station: string | null
  notes: string | null
  createdAt: string
}

export const EXPENSE_CATEGORIES = [
  'service',
  'repair',
  'parts',
  'tyres',
  'insurance',
  'registration',
  'accessories',
  'parking_toll',
  'washing',
  'other',
] as const
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export interface Expense {
  id: ID
  motorcycleId: ID
  date: string
  category: ExpenseCategory
  title: string
  amount: number
  odometerKm: number | null
  vendor: string | null
  notes: string | null
  createdAt: string
}

export interface MaintenanceReminder {
  id: ID
  motorcycleId: ID
  title: string
  /** Due when either limit is reached, whichever comes first. */
  intervalKm: number | null
  intervalMonths: number | null
  lastDoneDate: string
  lastDoneOdometerKm: number
}
