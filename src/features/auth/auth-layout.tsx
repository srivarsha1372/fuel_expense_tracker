import type { ReactNode } from 'react'
import { Fuel } from 'lucide-react'

/** Centred, single-column layout for signed-out screens. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <div className="mb-8 flex items-center gap-2.5">
        <span className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Fuel className="size-5" aria-hidden />
        </span>
        <span className="text-xl font-bold tracking-tight">FuelLog</span>
      </div>
      <h1 className="text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-[15px] text-muted-foreground">{subtitle}</p>}
      <div className="mt-6">{children}</div>
    </main>
  )
}

export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'rounded-md bg-danger-soft px-3.5 py-3 text-sm text-danger'
          : 'rounded-md bg-success-soft px-3.5 py-3 text-sm text-success'
      }
    >
      {children}
    </div>
  )
}
