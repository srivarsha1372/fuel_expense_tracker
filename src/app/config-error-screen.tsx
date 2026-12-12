import { Settings2 } from 'lucide-react'

/** Shown instead of the app when the backend configuration is missing or unsafe. */
export function ConfigErrorScreen({ message }: { message: string }) {
  return (
    <main className="pt-safe mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-full bg-warning-soft text-warning">
        <Settings2 className="size-7" aria-hidden />
      </div>
      <h1 className="text-xl font-semibold">FuelLog isn’t configured</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">{message}</p>
      <p className="mt-4 text-[13px] text-muted-foreground">See README → “Supabase setup”.</p>
    </main>
  )
}
