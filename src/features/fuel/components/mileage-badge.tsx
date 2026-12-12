import { CheckCircle2, CircleDashed } from 'lucide-react'
import { Badge } from '@/components/ui/feedback'
import type { MileageSummary } from '@/lib/calculations'

/** Always makes the confirmed/estimated distinction explicit (icon + label, not colour alone). */
export function MileageBadge({ status }: { status: MileageSummary['status'] }) {
  if (status === 'confirmed')
    return (
      <Badge tone="success">
        <CheckCircle2 aria-hidden /> Confirmed
      </Badge>
    )
  if (status === 'estimated')
    return (
      <Badge tone="warning">
        <CircleDashed aria-hidden /> Estimated
      </Badge>
    )
  return <Badge>Not enough data</Badge>
}
