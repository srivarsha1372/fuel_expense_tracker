import type { MaintenanceReminder } from '@/types/domain'
import { addMonths, daysBetween } from '@/lib/date'

export type ReminderState = 'ok' | 'due_soon' | 'overdue'

export interface ReminderStatus {
  state: ReminderState
  /** Remaining km until due (negative when overdue). null if no km interval. */
  kmRemaining: number | null
  /** Remaining days until due (negative when overdue). null if no time interval. */
  daysRemaining: number | null
  /** 0..1 progress through the interval, using whichever limit is closest. */
  progress: number
}

const DUE_SOON_KM = 300
const DUE_SOON_DAYS = 15

export function reminderStatus(
  reminder: MaintenanceReminder,
  currentOdometerKm: number,
  today: string,
): ReminderStatus {
  let kmRemaining: number | null = null
  let daysRemaining: number | null = null
  const progressValues: number[] = []

  if (reminder.intervalKm) {
    const ridden = currentOdometerKm - reminder.lastDoneOdometerKm
    kmRemaining = reminder.intervalKm - ridden
    progressValues.push(ridden / reminder.intervalKm)
  }
  if (reminder.intervalMonths) {
    const dueDate = addMonths(reminder.lastDoneDate, reminder.intervalMonths)
    const total = daysBetween(reminder.lastDoneDate, dueDate)
    daysRemaining = daysBetween(today, dueDate)
    progressValues.push(total > 0 ? (total - daysRemaining) / total : 1)
  }

  const overdue = (kmRemaining !== null && kmRemaining <= 0) || (daysRemaining !== null && daysRemaining <= 0)
  const soon =
    (kmRemaining !== null && kmRemaining <= DUE_SOON_KM) || (daysRemaining !== null && daysRemaining <= DUE_SOON_DAYS)

  return {
    state: overdue ? 'overdue' : soon ? 'due_soon' : 'ok',
    kmRemaining,
    daysRemaining,
    progress: Math.min(1, Math.max(0, ...progressValues, 0)),
  }
}
