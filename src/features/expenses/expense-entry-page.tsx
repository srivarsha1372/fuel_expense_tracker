import { useRef } from 'react'
import { useNavigate } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { TaskHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorState, Skeleton } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/form-controls'
import { useToast } from '@/components/ui/toast'
import { useBikeData } from '@/hooks/use-bike-data'
import { todayISO } from '@/lib/date'
import { formatKm } from '@/lib/format'
import { cn, createId } from '@/lib/utils'
import { useCreateExpense } from '@/services/queries'
import { EXPENSE_CATEGORIES, type Motorcycle } from '@/types/domain'
import { CATEGORY_META } from './categories'
import { createExpenseFormSchema, type ExpenseFormInput, type ExpenseFormOutput } from './schema'

export default function ExpenseEntryPage() {
  const { motorcycle, currentOdometerKm, isLoading, error, refetch } = useBikeData()
  return (
    <>
      <TaskHeader title="Add expense" />
      {error ? (
        <ErrorState message={error.message} onRetry={refetch} />
      ) : isLoading || !motorcycle ? (
        <Skeleton className="h-96" />
      ) : (
        <ExpenseForm motorcycle={motorcycle} currentOdometerKm={currentOdometerKm} />
      )}
    </>
  )
}

const schemaFor = (today: string) => createExpenseFormSchema({ today })

function ExpenseForm({ motorcycle, currentOdometerKm }: { motorcycle: Motorcycle; currentOdometerKm: number }) {
  const navigate = useNavigate()
  const toast = useToast()
  const createExpense = useCreateExpense()
  const inFlight = useRef(false)
  // One id per form: a retried save after a network error is stored at most once.
  const expenseId = useRef(createId())
  const today = todayISO()

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormInput, unknown, ExpenseFormOutput>({
    resolver: zodResolver(schemaFor(today)),
    defaultValues: { category: 'service', amount: '', title: '', date: today, odometerKm: '', vendor: '', notes: '' },
  })
  const category = useWatch({ control, name: 'category' })

  const onSubmit = async (values: ExpenseFormOutput) => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      await createExpense.mutateAsync({ ...values, id: expenseId.current, motorcycleId: motorcycle.id })
      toast('Expense saved')
      navigate('/expenses', { replace: true })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save. Try again.', 'error')
    } finally {
      inFlight.current = false
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Card className="p-4">
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Category</legend>
          <div className="grid grid-cols-4 gap-2 min-[400px]:grid-cols-5">
            {EXPENSE_CATEGORIES.map((c) => {
              const { label, icon: Icon } = CATEGORY_META[c]
              const selected = c === category
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setValue('category', c)}
                  className={cn(
                    'flex min-h-16 flex-col items-center justify-center gap-1 rounded-md border px-1 py-2 text-[11px] font-medium leading-tight',
                    selected ? 'border-primary bg-primary-soft text-primary' : 'bg-card text-muted-foreground',
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  <span className="text-center">{label}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
      </Card>

      <Card className="space-y-4 p-4">
        <Field label="Amount (₹)" error={errors.amount?.message}>
          {(p) => <Input {...p} {...register('amount')} inputMode="decimal" autoComplete="off" placeholder="0" className="h-14 text-2xl font-semibold" />}
        </Field>
        <Field label="Description" error={errors.title?.message} hint="Optional — defaults to the category name">
          {(p) => <Input {...p} {...register('title')} autoComplete="off" placeholder={CATEGORY_META[category].label} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" error={errors.date?.message}>
            {(p) => <Input {...p} {...register('date')} type="date" max={today} />}
          </Field>
          <Field label="Odometer (km)" error={errors.odometerKm?.message}>
            {(p) => (
              <Input {...p} {...register('odometerKm')} inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder={String(currentOdometerKm)} />
            )}
          </Field>
        </div>
        <p className="-mt-2 text-[12px] text-muted-foreground">Current odometer about {formatKm(currentOdometerKm)}.</p>
      </Card>

      <Card className="space-y-4 p-4">
        <Field label="Vendor / workshop" error={errors.vendor?.message}>
          {(p) => <Input {...p} {...register('vendor')} autoComplete="off" placeholder="Optional" />}
        </Field>
        <Field label="Notes" error={errors.notes?.message}>
          {(p) => <Textarea {...p} {...register('notes')} rows={2} placeholder="Optional" />}
        </Field>
      </Card>

      <div className="pb-safe sticky bottom-0 -mx-4 bg-gradient-to-t from-background from-70% to-transparent px-4 pt-4 md:static md:mx-0 md:bg-none md:px-0">
        <Button type="submit" size="lg" block loading={isSubmitting || createExpense.isPending}>
          Save expense
        </Button>
      </div>
    </form>
  )
}
