import { useMemo } from 'react'
import { useActiveMotorcycle } from '@/app/providers/active-motorcycle'
import { useExpenses, useFuelEntries, useReminders } from '@/services/queries'
import { sortByOdometer, summariseMileage } from '@/lib/calculations'

/** Loads everything for the active motorcycle plus derived values shared by several screens. */
export function useBikeData() {
  const { active, isLoading: bikesLoading, error: bikesError, refetch: refetchBikes } = useActiveMotorcycle()
  const fuelQ = useFuelEntries(active?.id)
  const expensesQ = useExpenses(active?.id)
  const remindersQ = useReminders(active?.id)

  const fuel = useMemo(() => fuelQ.data ?? [], [fuelQ.data])
  const expenses = useMemo(() => expensesQ.data ?? [], [expensesQ.data])
  const reminders = useMemo(() => remindersQ.data ?? [], [remindersQ.data])

  const mileage = useMemo(() => summariseMileage(fuel), [fuel])
  const currentOdometerKm = useMemo(() => {
    const readings = [
      active?.initialOdometerKm ?? 0,
      ...fuel.map((f) => f.odometerKm),
      ...expenses.map((e) => e.odometerKm ?? 0),
    ]
    return Math.max(...readings)
  }, [active, fuel, expenses])
  const latestFill = useMemo(() => sortByOdometer(fuel).at(-1), [fuel])

  const isLoading = bikesLoading || fuelQ.isLoading || expensesQ.isLoading || remindersQ.isLoading
  const error = bikesError ?? fuelQ.error ?? expensesQ.error ?? remindersQ.error

  return {
    motorcycle: active,
    fuel,
    expenses,
    reminders,
    mileage,
    currentOdometerKm,
    latestFill,
    isLoading,
    error,
    refetch: () => {
      refetchBikes()
      void fuelQ.refetch()
      void expensesQ.refetch()
      void remindersQ.refetch()
    },
  }
}
