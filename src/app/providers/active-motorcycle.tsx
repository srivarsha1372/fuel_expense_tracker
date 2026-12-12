import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useMotorcycles } from '@/services/queries'
import type { Motorcycle } from '@/types/domain'
import { useAuth } from './auth'

const storageKey = (userId: string) => `fuellog-active-motorcycle:${userId}`

interface ActiveMotorcycleContextValue {
  motorcycles: Motorcycle[]
  active: Motorcycle | undefined
  setActiveId: (id: string) => void
  isLoading: boolean
  error: Error | null
  refetch: () => void
}

const Ctx = createContext<ActiveMotorcycleContextValue | null>(null)

function readStored(userId: string): string | null {
  try {
    return localStorage.getItem(storageKey(userId))
  } catch {
    return null
  }
}

/** Must be rendered for a signed-in user. Remembers the chosen bike per account. */
export function ActiveMotorcycleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id ?? 'anonymous'
  const { data, isLoading, error, refetch } = useMotorcycles(!!user)
  const [selection, setSelection] = useState<{ userId: string; id: string | null }>(() => ({ userId, id: readStored(userId) }))
  const storedId = selection.userId === userId ? selection.id : readStored(userId)

  const motorcycles = useMemo(() => data ?? [], [data])
  const active =
    motorcycles.find((m) => m.id === storedId) ?? motorcycles.find((m) => m.isPrimary) ?? motorcycles[0]

  const setActiveId = useCallback(
    (id: string) => {
      setSelection({ userId, id })
      try {
        localStorage.setItem(storageKey(userId), id)
      } catch {
        /* storage unavailable */
      }
    },
    [userId],
  )

  const value = useMemo(
    () => ({ motorcycles, active, setActiveId, isLoading, error, refetch: () => void refetch() }),
    [motorcycles, active, setActiveId, isLoading, error, refetch],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useActiveMotorcycle() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useActiveMotorcycle must be used within ActiveMotorcycleProvider')
  return ctx
}
