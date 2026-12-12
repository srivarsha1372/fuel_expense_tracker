import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bike, Check, Cloud, CloudOff, LogOut, Monitor, Moon, Pencil, Plus, Sun } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { Card, CardHeader } from '@/components/ui/card'
import { Badge, ErrorState, Skeleton } from '@/components/ui/feedback'
import { Stat } from '@/components/ui/stat'
import { useActiveMotorcycle } from '@/app/providers/active-motorcycle'
import { useTheme, type ThemePreference } from '@/app/providers/theme'
import { useAuth } from '@/app/providers/auth'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { useBikeData } from '@/hooks/use-bike-data'
import { reminderStatus, summariseCost } from '@/lib/calculations'
import { todayISO } from '@/lib/date'
import { formatDate, formatINRWhole, formatKm, formatKmpl } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ReminderRow } from './components/reminder-row'

export default function GaragePage() {
  const { motorcycles, setActiveId } = useActiveMotorcycle()
  const { motorcycle, fuel, expenses, reminders, mileage, currentOdometerKm, isLoading, error, refetch } = useBikeData()
  const today = todayISO()

  const lifetime = useMemo(
    () => summariseCost(fuel, expenses, motorcycle?.initialOdometerKm),
    [fuel, expenses, motorcycle?.initialOdometerKm],
  )
  const reminderStatuses = useMemo(
    () =>
      reminders
        .map((r) => ({ reminder: r, status: reminderStatus(r, currentOdometerKm, today) }))
        .sort((a, b) => b.status.progress - a.status.progress),
    [reminders, currentOdometerKm, today],
  )

  return (
    <>
      <PageHeader title="Garage" subtitle="Your motorcycles, maintenance and settings" />
      {error ? (
        <ErrorState message={error.message} onRetry={refetch} />
      ) : isLoading || !motorcycle ? (
        <div className="space-y-4">
          <Skeleton className="h-56" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active motorcycle */}
          <Card className="overflow-hidden">
            <div className="bg-primary-soft px-4 pb-4 pt-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-primary">
                    {motorcycle.make} · {motorcycle.year}
                  </p>
                  <h2 className="mt-0.5 truncate text-2xl font-bold tracking-tight">{motorcycle.model}</h2>
                  <p className="text-[13px] text-muted-foreground">{motorcycle.colour}</p>
                </div>
                <Link
                  to={`/garage/${motorcycle.id}/edit`}
                  className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-card px-3 text-[13px] font-semibold text-primary"
                >
                  <Pencil className="size-3.5" aria-hidden /> Edit
                </Link>
              </div>
              <div className="mt-4 inline-flex rounded-md border-2 border-foreground/80 bg-card px-2.5 py-1 font-mono text-[15px] font-bold tracking-[0.12em]">
                {motorcycle.registrationNumber}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 p-4">
              <Stat label="Odometer" value={formatKm(currentOdometerKm)} />
              <Stat label="Tank" value={`${motorcycle.fuelTankCapacityLitres} L`} />
              <Stat label="Mileage" value={mileage.status === 'insufficient' ? '—' : formatKmpl(mileage.kmPerLitre)} sub={mileage.status === 'estimated' ? 'Estimated' : undefined} />
              <Stat label="Tracked" value={formatKm(lifetime.distanceKm)} />
              <Stat label="Total spent" value={formatINRWhole(lifetime.totalSpend)} />
              <Stat label="Cost / km" value={lifetime.costPerKm !== null ? `₹${lifetime.costPerKm.toFixed(2)}` : '—'} />
            </div>
            {motorcycle.purchaseDate && (
              <p className="border-t px-4 py-3 text-[13px] text-muted-foreground">Owned since {formatDate(motorcycle.purchaseDate)}</p>
            )}
          </Card>

          {/* Maintenance */}
          <Card>
            <CardHeader title="Maintenance schedule" description="Due by distance or time, whichever comes first" />
            <div className="mt-1 divide-y">
              {reminderStatuses.map(({ reminder, status }) => (
                <ReminderRow key={reminder.id} reminder={reminder} status={status} />
              ))}
              {reminderStatuses.length === 0 && <p className="px-4 pb-4 text-sm text-muted-foreground">No reminders set.</p>}
            </div>
          </Card>

          {/* All motorcycles */}
          <Card>
            <CardHeader
              title="My motorcycles"
              description={`${motorcycles.length} in garage`}
              action={
                <Link to="/garage/new" className="flex h-9 items-center gap-1 rounded-full bg-primary-soft px-3 text-[13px] font-semibold text-primary">
                  <Plus className="size-4" aria-hidden /> Add
                </Link>
              }
            />
            <ul className="mt-2 divide-y">
              {motorcycles.map((m) => {
                const selected = m.id === motorcycle.id
                return (
                  <li key={m.id} className="flex items-center">
                    <button
                      type="button"
                      onClick={() => setActiveId(m.id)}
                      aria-pressed={selected}
                      aria-label={`Switch to ${m.name}`}
                      className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left active:bg-muted"
                    >
                      <div className={cn('grid size-10 place-items-center rounded-full', selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                        <Bike className="size-5" aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[15px] font-semibold">{m.name}</span>
                          {m.isPrimary && <Badge>Primary</Badge>}
                        </div>
                        <div className="truncate text-[13px] text-muted-foreground">
                          {m.make} · {m.registrationNumber}
                        </div>
                      </div>
                      {selected && <Check className="size-5 shrink-0 text-primary" aria-label="Active" />}
                    </button>
                    <Link
                      to={`/garage/${m.id}/edit`}
                      aria-label={`Edit ${m.name}`}
                      className="grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground mr-2 active:bg-muted"
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Card>

          <SettingsCard />
        </div>
      )}
    </>
  )
}

function SettingsCard() {
  const { preference, setPreference } = useTheme()
  const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ]
  return (
    <Card>
      <CardHeader title="Settings" />
      <div className="p-4">
        <p className="mb-2 text-[13px] font-medium text-muted-foreground" id="appearance-label">Appearance</p>
        <div role="radiogroup" aria-labelledby="appearance-label" className="grid grid-cols-3 gap-2">
          {options.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={preference === value}
              onClick={() => setPreference(value)}
              className={cn(
                'flex h-16 flex-col items-center justify-center gap-1 rounded-md border text-[13px] font-medium',
                preference === value ? 'border-primary bg-primary-soft text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>
      <AccountSection />
      <div className="border-t px-4 py-3 text-[12px] text-muted-foreground">
        All amounts in ₹ INR · distances in km · volumes in litres
      </div>
    </Card>
  )
}

function AccountSection() {
  const { user, isDemo, signOut } = useAuth()
  const toast = useToast()
  const [signingOut, setSigningOut] = useState(false)

  if (isDemo) {
    return (
      <div className="flex items-center gap-3 border-t px-4 py-3">
        <CloudOff className="size-5 shrink-0 text-warning" aria-hidden />
        <div className="text-[13px]">
          <p className="font-medium">Demo mode (development only)</p>
          <p className="text-muted-foreground">Sample data, not saved. Add Supabase keys to .env.local to use real accounts.</p>
        </div>
      </div>
    )
  }

  const onSignOut = async () => {
    setSigningOut(true)
    try {
      await signOut()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not sign out.', 'error')
      setSigningOut(false)
    }
  }

  return (
    <div className="space-y-3 border-t px-4 py-3">
      <div className="flex items-center gap-3">
        <Cloud className="size-5 shrink-0 text-success" aria-hidden />
        <div className="min-w-0 text-[13px]">
          <p className="font-medium">Saved to your account</p>
          <p className="truncate text-muted-foreground">{user?.email}</p>
        </div>
      </div>
      <Button variant="outline" block onClick={onSignOut} loading={signingOut}>
        <LogOut aria-hidden /> Sign out
      </Button>
    </div>
  )
}
