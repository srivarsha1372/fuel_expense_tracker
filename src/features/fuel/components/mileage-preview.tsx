import { CheckCircle2, CircleDashed, Flag, MinusCircle } from 'lucide-react'
import type { FuelEntryInsight } from '@/lib/calculations'
import { formatKm, formatKmpl, formatLitres } from '@/lib/format'

/** Explains, before saving, how this fill-up will count towards full-tank-to-full-tank mileage. */
export function MileagePreview({ insight }: { insight: FuelEntryInsight | null }) {
  if (!insight) return null
  const { role, segment } = insight

  let icon = <CircleDashed className="mt-0.5 size-4 shrink-0" aria-hidden />
  let text: string
  let tone = 'text-muted-foreground'

  switch (role) {
    case 'closes_segment':
      icon = <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
      tone = 'text-success'
      text = `Confirmed mileage for this tank: ${formatKmpl(segment!.kmPerLitre)} (${formatKm(segment!.distanceKm)} on ${formatLitres(segment!.fuelLitres)}).`
      break
    case 'in_segment':
      text = `Part of a tank that gave ${formatKmpl(segment!.kmPerLitre)}.`
      break
    case 'baseline':
      icon = <Flag className="mt-0.5 size-4 shrink-0" aria-hidden />
      text = 'Starts a new mileage reading. Mileage appears at your next full tank.'
      break
    case 'open':
      text = 'Counts towards mileage once you log your next full tank.'
      break
    case 'unmeasured':
      icon = <MinusCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      text = 'Not used for mileage: there is no full tank before it, or a fill-up was missed.'
      break
  }

  return (
    <p aria-live="polite" className={`flex gap-2 text-[13px] ${tone}`}>
      {icon}
      {text}
    </p>
  )
}
