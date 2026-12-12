import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Bike, Trash2 } from 'lucide-react'
import { useActiveMotorcycle } from '@/app/providers/active-motorcycle'
import { TaskHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback'
import { Field, Input, ToggleRow } from '@/components/ui/form-controls'
import { useToast } from '@/components/ui/toast'
import { todayISO } from '@/lib/date'
import { createId } from '@/lib/utils'
import { ValidationError } from '@/services'
import { useCreateMotorcycle, useDeleteMotorcycle, useExpenses, useFuelEntries, useUpdateMotorcycle } from '@/services/queries'
import type { Motorcycle } from '@/types/domain'
import {
  createMotorcycleFormSchema,
  toMotorcycleFormValues,
  type MotorcycleFormInput,
  type MotorcycleFormOutput,
} from './motorcycle-schema'

const FIELDS = new Set<keyof MotorcycleFormInput>([
  'name', 'make', 'model', 'year', 'registrationNumber', 'fuelTankCapacityLitres', 'initialOdometerKm', 'colour', 'purchaseDate',
])

/** Add (/garage/new) and edit (/garage/:id/edit) a motorcycle. */
export default function MotorcycleFormPage() {
  const { id } = useParams()
  const { motorcycles, isLoading, error, refetch } = useActiveMotorcycle()
  const editing = id ? motorcycles.find((m) => m.id === id) : undefined
  const title = id ? 'Edit motorcycle' : 'Add motorcycle'

  if (error) return <><TaskHeader title={title} /><ErrorState message={error.message} onRetry={refetch} /></>
  if (isLoading) return <><TaskHeader title={title} /><Skeleton className="h-[480px]" /></>
  if (id && !editing) {
    return (
      <>
        <TaskHeader title={title} />
        <EmptyState icon={Bike} title="Motorcycle not found" description="It may have been deleted." />
      </>
    )
  }
  return (
    <>
      <TaskHeader title={title} />
      <MotorcycleForm key={editing?.id ?? 'new'} motorcycle={editing} isFirst={motorcycles.length === 0} />
    </>
  )
}

function MotorcycleForm({ motorcycle, isFirst }: { motorcycle: Motorcycle | undefined; isFirst: boolean }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { setActiveId } = useActiveMotorcycle()
  const create = useCreateMotorcycle()
  const update = useUpdateMotorcycle()
  const today = todayISO()
  // Stable id for this form: retrying a create after a network error cannot duplicate the bike.
  const newId = useRef(createId())
  const inFlight = useRef(false)
  const schema = useMemo(() => createMotorcycleFormSchema({ today }), [today])

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MotorcycleFormInput, unknown, MotorcycleFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: toMotorcycleFormValues(motorcycle, isFirst),
  })

  const onSubmit = async (values: MotorcycleFormOutput) => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      if (motorcycle) {
        await update.mutateAsync({ id: motorcycle.id, input: values })
        toast('Motorcycle updated')
        navigate('/garage', { replace: true })
      } else {
        // The first motorcycle is always primary.
        const created = await create.mutateAsync({ ...values, isPrimary: values.isPrimary || isFirst, id: newId.current })
        setActiveId(created.id)
        toast(`${created.name} added`)
        navigate(isFirst ? '/' : '/garage', { replace: true })
      }
    } catch (e) {
      if (e instanceof ValidationError && e.field && FIELDS.has(e.field as keyof MotorcycleFormInput)) {
        setError(e.field as keyof MotorcycleFormInput, { message: e.message }, { shouldFocus: true })
      } else {
        toast(e instanceof Error ? e.message : 'Could not save. Try again.', 'error')
      }
    } finally {
      inFlight.current = false
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {isFirst && (
        <p className="px-1 text-[15px] text-muted-foreground">
          Add the motorcycle you want to track. You can add more later from the Garage.
        </p>
      )}
      <Card className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Make" error={errors.make?.message}>
            {(p) => <Input {...p} {...register('make')} autoComplete="off" placeholder="Royal Enfield" />}
          </Field>
          <Field label="Model" error={errors.model?.message}>
            {(p) => <Input {...p} {...register('model')} autoComplete="off" placeholder="Classic 350" />}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Year" error={errors.year?.message}>
            {(p) => <Input {...p} {...register('year')} inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="2023" />}
          </Field>
          <Field label="Tank capacity (L)" error={errors.fuelTankCapacityLitres?.message}>
            {(p) => <Input {...p} {...register('fuelTankCapacityLitres')} inputMode="decimal" autoComplete="off" placeholder="13" />}
          </Field>
        </div>
        <Field label="Registration number" error={errors.registrationNumber?.message}>
          {(p) => (
            <Input {...p} {...register('registrationNumber')} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="KA 01 AB 1234" className="uppercase" />
          )}
        </Field>
        <Field
          label="Current odometer (km)"
          error={errors.initialOdometerKm?.message}
          hint={motorcycle ? 'Reading when you started tracking this motorcycle.' : 'The reading right now. Used as the starting point.'}
        >
          {(p) => <Input {...p} {...register('initialOdometerKm')} inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="0" />}
        </Field>
      </Card>

      <Card className="space-y-4 p-4">
        <Field label="Nickname" error={errors.name?.message} hint="Optional — shown in the app. Defaults to the model.">
          {(p) => <Input {...p} {...register('name')} autoComplete="off" placeholder="My Classic" />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Colour" error={errors.colour?.message}>
            {(p) => <Input {...p} {...register('colour')} autoComplete="off" placeholder="Optional" />}
          </Field>
          <Field label="Purchased on" error={errors.purchaseDate?.message}>
            {(p) => <Input {...p} {...register('purchaseDate')} type="date" max={today} />}
          </Field>
        </div>
        {!isFirst && <ToggleRow title="Primary motorcycle" description="Opened by default when you launch FuelLog." {...register('isPrimary')} />}
      </Card>

      <div className="pb-safe sticky bottom-0 -mx-4 bg-gradient-to-t from-background from-70% to-transparent px-4 pt-4 md:static md:mx-0 md:bg-none md:px-0">
        <Button type="submit" size="lg" block loading={isSubmitting || create.isPending || update.isPending}>
          {motorcycle ? 'Save changes' : 'Add motorcycle'}
        </Button>
      </div>

      {motorcycle && <DeleteMotorcycle motorcycle={motorcycle} />}
    </form>
  )
}

function DeleteMotorcycle({ motorcycle }: { motorcycle: Motorcycle }) {
  const navigate = useNavigate()
  const toast = useToast()
  const remove = useDeleteMotorcycle()
  const [open, setOpen] = useState(false)
  const fuel = useFuelEntries(motorcycle.id)
  const expenses = useExpenses(motorcycle.id)
  const counts = fuel.data && expenses.data ? `${fuel.data.length} fill-ups and ${expenses.data.length} expenses` : 'all its fill-ups and expenses'

  const confirm = async () => {
    try {
      await remove.mutateAsync(motorcycle.id)
      setOpen(false)
      toast(`${motorcycle.name} deleted`)
      navigate('/garage', { replace: true })
    } catch (e) {
      setOpen(false)
      toast(e instanceof Error ? e.message : 'Could not delete. Try again.', 'error')
    }
  }

  return (
    <>
      <Button variant="danger" block className="mt-2" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden /> Delete motorcycle
      </Button>
      <ConfirmDialog
        open={open}
        destructive
        title={`Delete ${motorcycle.name}?`}
        description={<>This permanently deletes {motorcycle.name} along with {counts}. This can’t be undone.</>}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={confirm}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}
