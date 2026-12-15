import { useState } from 'react'
import { useAuth } from '@/app/providers/auth'
import { useToast } from '@/components/ui/toast'

/**
 * Sign-out action shared by every place that offers it (sidebar, onboarding
 * gate, Garage). On success the auth provider clears cached data and
 * RequireAuth sends the user to the sign-in screen.
 */
export function useSignOut() {
  const { user, isDemo, signOut } = useAuth()
  const toast = useToast()
  const [signingOut, setSigningOut] = useState(false)

  const run = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not sign out.', 'error')
      setSigningOut(false)
    }
  }

  return { user, isDemo, signingOut, signOut: run }
}
