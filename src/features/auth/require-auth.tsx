import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Fuel } from 'lucide-react'
import { useAuth } from '@/app/providers/auth'

export function SplashScreen() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
      <span className="grid size-14 animate-pulse place-items-center rounded-2xl bg-primary text-primary-foreground">
        <Fuel className="size-7" aria-hidden />
      </span>
    </div>
  )
}

/** Gate for signed-in areas. Sends password-recovery sessions to the reset screen. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, recovering } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <SplashScreen />
  if (status === 'signedOut') return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (recovering) return <Navigate to="/reset-password" replace />
  return <>{children}</>
}
