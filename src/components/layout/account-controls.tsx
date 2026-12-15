import { CloudOff, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSignOut } from '@/features/auth/use-sign-out'

/** Top of the desktop sidebar: who is signed in, and a sign-out button that is always reachable. */
export function SidebarAccount() {
  const { user, isDemo, signingOut, signOut } = useSignOut()

  if (isDemo) {
    return (
      <div className="mb-5 flex items-center gap-2 rounded-md bg-warning-soft px-3 py-2 text-[12px] font-medium text-warning">
        <CloudOff className="size-4 shrink-0" aria-hidden />
        Demo mode · sample data
      </div>
    )
  }

  const email = user?.email ?? 'Your account'
  return (
    <section aria-label="Account" className="mb-5 rounded-lg border bg-background/50 p-2.5">
      <div className="flex items-center gap-2.5 px-0.5">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-[13px] font-semibold uppercase text-primary"
        >
          {email.charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">Signed in as</p>
          <p className="truncate text-[13px] font-medium" title={email}>
            {email}
          </p>
        </div>
      </div>
      <Button variant="outline" size="sm" block className="mt-2.5" onClick={signOut} loading={signingOut}>
        <LogOut className="size-4" aria-hidden /> Sign out
      </Button>
    </section>
  )
}

/**
 * "Signed in as … · Sign out" line for screens that block the rest of the app
 * (e.g. onboarding before the first motorcycle), so no one is ever stuck.
 */
export function SignedInAs() {
  const { user, isDemo, signingOut, signOut } = useSignOut()
  if (isDemo) return null
  return (
    <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1 text-[13px] text-muted-foreground">
      <span>
        Signed in as <span className="font-medium text-foreground">{user?.email ?? 'your account'}</span>
      </span>
      <span aria-hidden>·</span>
      <button
        type="button"
        onClick={signOut}
        disabled={signingOut}
        className="inline-flex h-11 items-center gap-1 px-1 font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60"
      >
        <LogOut className="size-3.5" aria-hidden />
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </p>
  )
}
