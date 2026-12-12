import { z } from 'zod'
import { EXPENSE_CATEGORIES } from '@/types/domain'
import { checkNumber, ISO_DATE } from '@/lib/validation'
import { CATEGORY_META } from './categories'

export const expenseFormFields = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.string(),
  title: z.string().max(80, 'Keep it under 80 characters'),
  date: z.string(),
  odometerKm: z.string(),
  vendor: z.string().max(80, 'Keep it under 80 characters'),
  notes: z.string().max(500, 'Keep it under 500 characters'),
})

export type ExpenseFormInput = z.input<typeof expenseFormFields>

export function createExpenseFormSchema({ today }: { today: string }) {
  return expenseFormFields.transform((v, ctx) => {
    const amount = checkNumber(ctx, 'amount', v.amount, { label: 'the amount', min: 1, max: 10_00_000, maxDecimals: 2, unit: '₹' })
    const odometerKm = v.odometerKm.trim()
      ? checkNumber(ctx, 'odometerKm', v.odometerKm, { label: 'the odometer', min: 0, max: 999_999, integer: true, unit: 'km' })
      : null
    if (!ISO_DATE.test(v.date)) ctx.addIssue({ code: 'custom', path: ['date'], message: 'Choose a date' })
    else if (v.date > today) ctx.addIssue({ code: 'custom', path: ['date'], message: 'Date can’t be in the future' })

    if (amount === null || ctx.issues.length > 0) return z.NEVER
    return {
      category: v.category,
      amount,
      title: v.title.trim() || CATEGORY_META[v.category].label,
      date: v.date,
      odometerKm,
      vendor: v.vendor.trim() || null,
      notes: v.notes.trim() || null,
    }
  })
}

export type ExpenseFormOutput = z.output<ReturnType<typeof createExpenseFormSchema>>
