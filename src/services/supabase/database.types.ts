/**
 * Database types for supabase-js. Mirrors supabase/migrations.
 * Regenerate with `npx supabase gen types typescript --linked` once the CLI is linked,
 * and keep this file in sync with every migration.
 */

type Timestamps = { created_at: string; updated_at: string }

export type MotorcycleRow = Timestamps & {
  id: string
  user_id: string
  name: string
  make: string
  model: string
  year: number
  registration_number: string
  fuel_tank_capacity_litres: number
  initial_odometer_km: number
  colour: string | null
  purchase_date: string | null
  is_primary: boolean
}

export type FuelEntryRow = Timestamps & {
  id: string
  user_id: string
  motorcycle_id: string
  filled_on: string
  odometer_km: number
  quantity_litres: number
  price_per_litre: number
  total_amount: number
  is_full_tank: boolean
  missed_previous_fill: boolean
  fuel_type: 'petrol' | 'premium_petrol'
  station: string | null
  notes: string | null
}

export type ExpenseRow = Timestamps & {
  id: string
  user_id: string
  motorcycle_id: string
  spent_on: string
  category: string
  title: string
  amount: number
  odometer_km: number | null
  vendor: string | null
  notes: string | null
}

export type MaintenanceReminderRow = Timestamps & {
  id: string
  user_id: string
  motorcycle_id: string
  title: string
  interval_km: number | null
  interval_months: number | null
  last_done_on: string
  last_done_odometer_km: number
}

/** Insert shape: server-defaulted columns optional, generated columns excluded. */
type InsertOf<Row, Required extends keyof Row> = Pick<Row, Required> &
  Partial<Omit<Row, Required | 'total_amount'>>

type Table<Row, Required extends keyof Row> = {
  Row: Row
  Insert: InsertOf<Row, Required>
  Update: Partial<InsertOf<Row, Required>>
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      motorcycles: Table<
        MotorcycleRow,
        'name' | 'make' | 'model' | 'year' | 'registration_number' | 'fuel_tank_capacity_litres'
      >
      fuel_entries: Table<FuelEntryRow, 'motorcycle_id' | 'filled_on' | 'odometer_km' | 'quantity_litres' | 'price_per_litre'>
      expenses: Table<ExpenseRow, 'motorcycle_id' | 'spent_on' | 'category' | 'title' | 'amount'>
      maintenance_reminders: Table<
        MaintenanceReminderRow,
        'motorcycle_id' | 'title' | 'last_done_on' | 'last_done_odometer_km'
      >
    }
    Views: Record<never, never>
    Functions: Record<never, never>
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
