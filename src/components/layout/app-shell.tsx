import { Suspense, useEffect, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Bike, Fuel, Plus, WifiOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback'
import { buttonVariants } from '@/components/ui/button'
import { useActiveMotorcycle } from '@/app/providers/active-motorcycle'
import { NAV_ITEMS } from './nav-items'
import { SidebarAccount, SignedInAs } from './account-controls'

/** Routes that are focused, full-screen tasks: no tab bar or FAB. */
const isTaskRoute = (path: string) => path.endsWith('/new') || path.endsWith('/edit')

export function AppShell() {
  const { pathname } = useLocation()
  const online = useOnlineStatus()
  const task = isTaskRoute(pathname)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="min-h-dvh md:flex">
      <SideNav />
      <div className="min-w-0 flex-1">
        {!online && (
          <div role="status" className="pt-safe sticky top-0 z-40 bg-warning-soft text-warning">
            <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-2 text-[13px] font-medium">
              <WifiOff className="size-4" aria-hidden />
              You’re offline. New entries can’t be saved until you reconnect.
            </div>
          </div>
        )}
        <main className={cn('mx-auto max-w-3xl px-4 md:px-8', task ? 'pb-10' : 'pb-[calc(env(safe-area-inset-bottom)+7.5rem)] md:pb-12')}>
          <Suspense fallback={<PageFallback />}>
            <MotorcycleGate pathname={pathname}>
              <Outlet />
            </MotorcycleGate>
          </Suspense>
        </main>
      </div>
      {!task && <AddButtonWhenReady pathname={pathname} />}
      {!task && <BottomNav />}
    </div>
  )
}

function PageFallback() {
  return (
    <div className="space-y-4 pt-16">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-40" />
      <Skeleton className="h-64" />
    </div>
  )
}

function BottomNav() {
  return (
    <nav
      aria-label="Primary"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-nav backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto flex max-w-lg">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex h-[52px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                )
              }
            >
              <Icon className="size-[22px]" aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function SideNav() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card px-3 py-6 md:flex">
      <Link to="/" className="mb-6 flex items-center gap-2 px-3">
        <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
          <Fuel className="size-4.5" aria-hidden />
        </span>
        <span className="text-lg font-bold tracking-tight">FuelLog</span>
      </Link>
      <SidebarAccount />
      <nav aria-label="Primary">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium',
                    isActive ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                <Icon className="size-[18px]" aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}

/** Thumb-reachable primary action; adapts to the current section. */
function AddButton({ pathname }: { pathname: string }) {
  const expense = pathname.startsWith('/expenses')
  const to = expense ? '/expenses/new' : '/fuel/new'
  const label = expense ? 'Add expense' : 'Add fuel'
  return (
    <Link
      to={to}
      className="fixed right-4 z-30 flex h-14 items-center gap-2 rounded-full bg-primary pl-4 pr-5 font-semibold text-primary-foreground shadow-lg shadow-black/15 active:opacity-85 bottom-[calc(env(safe-area-inset-bottom)+68px)] md:bottom-8 md:right-8"
    >
      <Plus className="size-5" aria-hidden strokeWidth={2.5} />
      {label}
    </Link>
  )
}

/**
 * Screens need an active motorcycle. Until one exists, show onboarding
 * instead of the requested page (except the add-motorcycle form itself).
 */
function MotorcycleGate({ pathname, children }: { pathname: string; children: ReactNode }) {
  const { motorcycles, isLoading, error, refetch } = useActiveMotorcycle()
  if (pathname === '/garage/new') return <>{children}</>
  if (error) return <div className="pt-safe pt-16"><ErrorState message={error.message} onRetry={refetch} /></div>
  if (isLoading) return <PageFallback />
  if (motorcycles.length === 0) {
    return (
      <div className="pt-safe pt-16">
        <EmptyState
          icon={Bike}
          title="Welcome to FuelLog"
          description="Add your motorcycle to start logging fill-ups, mileage and expenses."
          action={<Link to="/garage/new" className={buttonVariants({ size: 'lg' })}>Add your motorcycle</Link>}
        />
        <SignedInAs />
      </div>
    )
  }
  return <>{children}</>
}

function AddButtonWhenReady({ pathname }: { pathname: string }) {
  const { motorcycles } = useActiveMotorcycle()
  return motorcycles.length > 0 ? <AddButton pathname={pathname} /> : null
}
