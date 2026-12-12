import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { authService, backend } from '@/services'
import type { AuthEvent, AuthService, AuthUser } from '@/services/auth'

type Status = 'loading' | 'signedIn' | 'signedOut'

interface AuthContextValue {
  status: Status
  user: AuthUser | null
  /** True right after following a password-reset email link. */
  recovering: boolean
  isDemo: boolean
  signIn: AuthService['signIn']
  signUp: AuthService['signUp']
  signOut: AuthService['signOut']
  sendPasswordReset: AuthService['sendPasswordReset']
  updatePassword: AuthService['updatePassword']
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [recovering, setRecovering] = useState(false)
  const currentUserId = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const apply = (next: AuthUser | null, event: AuthEvent = 'OTHER') => {
      if (cancelled) return
      // Never let one account's cached data render for another.
      if (currentUserId.current !== (next?.id ?? null)) {
        queryClient.clear()
        currentUserId.current = next?.id ?? null
      }
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') setRecovering(false)
      setUser(next)
      setStatus(next ? 'signedIn' : 'signedOut')
    }

    const unsubscribe = authService.onChange((u, event) => apply(u, event))
    authService
      .getUser()
      .then((u) => apply(u))
      .catch(() => apply(null))

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      recovering,
      isDemo: backend.mode === 'demo',
      signIn: authService.signIn,
      signUp: authService.signUp,
      signOut: authService.signOut,
      sendPasswordReset: authService.sendPasswordReset,
      updatePassword: async (password) => {
        await authService.updatePassword(password)
        setRecovering(false)
      },
    }),
    [status, user, recovering],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
