import { AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import type { MaintenanceReminder } from '@/types/domain'
import type { ReminderStatus } from '@/lib/calculations'
import { Badge, ProgressBar } from '@/components/ui/feedback'
import { formatKm } from '@/lib/format'

function describeRemaining(s: ReminderStatus): string {
  const parts: string[] = []
  if (s.kmRemaining !== null)
    parts.push(s.kmRemaining > 0 ? `${formatKm(s.kmRemaining)} left` : `${formatKm(-s.kmRemaining)} over`)
  if (s.daysRemaining !== null)
    parts.push(s.daysRemaining > 0 ? `${s.daysRemaining} days left` : `${-s.daysRemaining} days overdue`)
  return parts.join(' · ')
}

export function ReminderRow({ reminder, status }: { reminder: MaintenanceReminder; status: ReminderStatus }) {
  const tone = status.state === 'overdue' ? 'danger' : status.state === 'due_soon' ? 'warning' : 'success'
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-[15px] font-medium">{reminder.title}</span>
        <Badge tone={tone}>
          {status.state === 'overdue' ? (
            <><AlertCircle aria-hidden /> Overdue</>
          ) : status.state === 'due_soon' ? (
            <><Clock aria-hidden /> Due soon</>
          ) : (
            <><CheckCircle2 aria-hidden /> OK</>
          )}
        </Badge>
      </div>
      <div className="mt-2">
        <ProgressBar value={status.progress} tone={tone} label={`${reminder.title} interval used`} />
      </div>
      <div className="mt-1.5 text-[12px] text-muted-foreground">{describeRemaining(status)}</div>
    </div>
  )
}
