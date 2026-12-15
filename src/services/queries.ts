import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { repository, type FuelEntryUpdate, type MotorcycleUpdate, type NewExpense, type NewFuelEntry, type NewMotorcycle } from '@/services'

export const queryKeys = {
  motorcycles: ['motorcycles'] as const,
  fuel: (motorcycleId: string) => ['fuel', motorcycleId] as const,
  expenses: (motorcycleId: string) => ['expenses', motorcycleId] as const,
  reminders: (motorcycleId: string) => ['reminders', motorcycleId] as const,
}

export function useMotorcycles(enabled = true) {
  return useQuery({ queryKey: queryKeys.motorcycles, queryFn: () => repository.listMotorcycles(), enabled })
}

export function useFuelEntries(motorcycleId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.fuel(motorcycleId ?? ''),
    queryFn: () => repository.listFuelEntries(motorcycleId!),
    enabled: !!motorcycleId,
  })
}

export function useExpenses(motorcycleId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.expenses(motorcycleId ?? ''),
    queryFn: () => repository.listExpenses(motorcycleId!),
    enabled: !!motorcycleId,
  })
}

export function useReminders(motorcycleId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.reminders(motorcycleId ?? ''),
    queryFn: () => repository.listReminders(motorcycleId!),
    enabled: !!motorcycleId,
  })
}

export function useCreateMotorcycle() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NewMotorcycle) => repository.createMotorcycle(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.motorcycles }),
  })
}

export function useUpdateMotorcycle() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: MotorcycleUpdate }) => repository.updateMotorcycle(id, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.motorcycles }),
  })
}

export function useDeleteMotorcycle() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repository.deleteMotorcycle(id),
    onSuccess: (_void, id) => {
      for (const key of [queryKeys.fuel(id), queryKeys.expenses(id), queryKeys.reminders(id)]) qc.removeQueries({ queryKey: key })
      return qc.invalidateQueries({ queryKey: queryKeys.motorcycles })
    },
  })
}

export function useCreateFuelEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NewFuelEntry) => repository.createFuelEntry(input),
    onSuccess: (entry) => qc.invalidateQueries({ queryKey: queryKeys.fuel(entry.motorcycleId) }),
  })
}

export function useUpdateFuelEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: FuelEntryUpdate }) => repository.updateFuelEntry(id, input),
    onSuccess: (entry) => qc.invalidateQueries({ queryKey: queryKeys.fuel(entry.motorcycleId) }),
  })
}

export function useDeleteFuelEntry(motorcycleId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repository.deleteFuelEntry(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.fuel(motorcycleId) }),
  })
}

export function useCreateExpense() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: NewExpense) => repository.createExpense(input),
    onSuccess: (e) => qc.invalidateQueries({ queryKey: queryKeys.expenses(e.motorcycleId) }),
  })
}

export function useDeleteExpense(motorcycleId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repository.deleteExpense(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.expenses(motorcycleId) }),
  })
}
