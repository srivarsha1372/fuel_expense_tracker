import { Bike, ChevronDown } from 'lucide-react'
import { useActiveMotorcycle } from '@/app/providers/active-motorcycle'
import { Skeleton } from '@/components/ui/feedback'

/** Native <select> overlaid on a chip: gives the iOS wheel picker for free. */
export function MotorcycleSwitcher() {
  const { motorcycles, active, setActiveId, isLoading } = useActiveMotorcycle()
  if (isLoading) return <Skeleton className="h-9 w-36 rounded-full" />
  if (!active) return <span />

  return (
    <label className="relative inline-flex h-9 max-w-[70vw] items-center gap-1.5 rounded-full border bg-card pl-3 pr-2.5 text-[13px] font-semibold">
      <Bike className="size-4 text-primary" aria-hidden />
      <span className="truncate">{active.name}</span>
      {motorcycles.length > 1 && <ChevronDown className="size-4 text-muted-foreground" aria-hidden />}
      <span className="sr-only">Active motorcycle</span>
      {motorcycles.length > 1 && (
        <select
          className="absolute inset-0 cursor-pointer opacity-0"
          value={active.id}
          onChange={(e) => setActiveId(e.target.value)}
        >
          {motorcycles.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {m.registrationNumber}
            </option>
          ))}
        </select>
      )}
    </label>
  )
}
