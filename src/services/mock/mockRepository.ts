/**
 * DEVELOPMENT-ONLY in-memory repository, used when Supabase is not configured
 * in `npm run dev`. Never bundled into production builds. Data resets on reload.
 */
import { checkFuelEntryAgainstHistory } from '@/features/fuel/logic'
import { fuelTotal, roundMoney } from '@/lib/calculations/money'
import { createId } from '@/lib/utils'
import type { Expense, FuelEntry, Motorcycle } from '@/types/domain'
import { RepositoryError, ValidationError, type Repository } from '../repository'
import { createSeedData } from './seed'

const LATENCY_MS = 250
const delay = <T,>(value: T): Promise<T> => new Promise((r) => setTimeout(() => r(structuredClone(value)), LATENCY_MS))
const normaliseReg = (r: string) => r.toUpperCase().replace(/[^A-Z0-9]/g, '')

export function createMockRepository(): Repository {
  const db = createSeedData()

  const assertMotorcycle = (id: string) => {
    if (!db.motorcycles.some((m) => m.id === id)) throw new ValidationError('That motorcycle no longer exists.', 'motorcycleId')
  }

  const assertUniqueReg = (reg: string, exceptId?: string) => {
    if (db.motorcycles.some((m) => m.id !== exceptId && normaliseReg(m.registrationNumber) === normaliseReg(reg))) {
      throw new ValidationError('You already have a motorcycle with this registration number.', 'registrationNumber')
    }
  }

  /** Mirrors the database trigger: one primary per user. */
  const applyPrimary = (bike: Motorcycle) => {
    if (bike.isPrimary) for (const m of db.motorcycles) if (m.id !== bike.id) m.isPrimary = false
  }

  return {
    listMotorcycles: () => delay([...db.motorcycles].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))),

    async createMotorcycle(input) {
      const existing = input.id ? db.motorcycles.find((m) => m.id === input.id) : undefined
      if (existing) return delay(existing)
      assertUniqueReg(input.registrationNumber)
      const bike: Motorcycle = { ...input, id: input.id ?? createId() }
      applyPrimary(bike)
      db.motorcycles.push(bike)
      return delay(bike)
    },

    async updateMotorcycle(id, input) {
      const bike = db.motorcycles.find((m) => m.id === id)
      if (!bike) throw new RepositoryError('That motorcycle could not be found.')
      assertUniqueReg(input.registrationNumber, id)
      Object.assign(bike, input)
      applyPrimary(bike)
      return delay(bike)
    },

    async deleteMotorcycle(id) {
      const bike = db.motorcycles.find((m) => m.id === id)
      if (!bike) throw new RepositoryError('That motorcycle could not be found.')
      db.motorcycles = db.motorcycles.filter((m) => m.id !== id)
      db.fuel = db.fuel.filter((f) => f.motorcycleId !== id)
      db.expenses = db.expenses.filter((e) => e.motorcycleId !== id)
      db.reminders = db.reminders.filter((r) => r.motorcycleId !== id)
      if (bike.isPrimary && db.motorcycles[0]) db.motorcycles[0].isPrimary = true
      return delay(undefined)
    },

    listFuelEntries: (motorcycleId) =>
      delay(
        db.fuel
          .filter((f) => f.motorcycleId === motorcycleId)
          .sort((a, b) => b.date.localeCompare(a.date) || b.odometerKm - a.odometerKm),
      ),

    async createFuelEntry(input) {
      const existing = input.id ? db.fuel.find((f) => f.id === input.id) : undefined
      if (existing) return delay(existing)
      assertMotorcycle(input.motorcycleId)
      const history = db.fuel.filter((f) => f.motorcycleId === input.motorcycleId)
      const problem = checkFuelEntryAgainstHistory(input, history)
      if (problem) throw new ValidationError(problem.message, problem.field)
      const entry: FuelEntry = {
        ...input,
        id: input.id ?? createId(),
        totalAmount: fuelTotal(input.quantityLitres, input.pricePerLitre),
        createdAt: new Date().toISOString(),
      }
      db.fuel.push(entry)
      return delay(entry)
    },

    async deleteFuelEntry(id) {
      db.fuel = db.fuel.filter((f) => f.id !== id)
      return delay(undefined)
    },

    listExpenses: (motorcycleId) =>
      delay(db.expenses.filter((e) => e.motorcycleId === motorcycleId).sort((a, b) => b.date.localeCompare(a.date))),

    async createExpense(input) {
      const existing = input.id ? db.expenses.find((e) => e.id === input.id) : undefined
      if (existing) return delay(existing)
      assertMotorcycle(input.motorcycleId)
      const expense: Expense = {
        ...input,
        amount: roundMoney(input.amount),
        id: input.id ?? createId(),
        createdAt: new Date().toISOString(),
      }
      db.expenses.push(expense)
      return delay(expense)
    },

    async deleteExpense(id) {
      db.expenses = db.expenses.filter((e) => e.id !== id)
      return delay(undefined)
    },

    listReminders: (motorcycleId) => delay(db.reminders.filter((r) => r.motorcycleId === motorcycleId)),
  }
}
