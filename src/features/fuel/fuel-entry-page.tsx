import { useMemo, useRef } from 'react'
import { useNavigate } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { TaskHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorState, Skeleton } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea, ToggleRow } from '@/components/ui/form-controls'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useToast } from '@/components/ui/toast'
import { useBikeData } from '@/hooks/use-bike-data'
import { fuelTotal, litresForAmount } from '@/lib/calculations'
import { todayISO } from '@/lib/date'
import { formatINR, formatKm, formatNumber } from '@/lib/format'
import { parseDecimal } from '@/lib/validation'
import { createId } from '@/lib/utils'
import { ValidationError } from '@/services'
import { useCreateFuelEntry } from '@/services/queries'
import type { FuelEntry, Motorcycle } from '@/types/domain'
import { checkFuelEntryAgainstHistory } from './logic'
import { createFuelFormSchema, type EntryMode, type FuelFormInput, type FuelFormOutput } from './schema'

export default function FuelEntryPage() {
  const { motorcycle, fuel, latestFill, isLoading, error, refetch } = useBikeData()

  return (
    <>
      <TaskHeader title="Add fuel" />
      {error ? (
        <ErrorState message={error.message} onRetry={refetch} />
      ) : isLoading || !motorcycle ? (
        <div className="space-y-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <FuelForm motorcycle={motorcycle} history={fuel} latestFill={latestFill} />
      )}
    </>
  )
}

function FuelForm({
  motorcycle,
  history,
  latestFill,
}: {
  motorcycle: Motorcycle
  history: FuelEntry[]
  latestFill: FuelEntry | undefined
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const createEntry = useCreateFuelEntry()
  const inFlight = useRef(false)
  // One id per form: a retried save after a network error is stored at most once.
  const entryId = useRef(createId())
  const today = todayISO()

  const schema = useMemo(
    () => createFuelFormSchema({ tankCapacityLitres: motorcycle.fuelTankCapacityLitres, today }),
    [motorcycle.fuelTankCapacityLitres, today],
  )

  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FuelFormInput, unknown, FuelFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: {
      mode: 'litres',
      pricePerLitre: latestFill ? latestFill.pricePerLitre.toFixed(2) : '',
      quantity: '',
      amount: '',
      odometerKm: '',
      date: today,
      isFullTank: true,
      missedPreviousFill: false,
      fuelType: latestFill?.fuelType ?? 'petrol',
      station: latestFill?.station ?? '',
      notes: '',
    },
  })

  const [mode, priceRaw, quantityRaw, amountRaw, odoRaw] = useWatch({
    control,
    name: ['mode', 'pricePerLitre', 'quantity', 'amount', 'odometerKm'],
  })

  // Live preview of the computed side of the transaction.
  const preview = useMemo(() => {
    const price = parseDecimal(priceRaw)
    if (!price) return null
    if (mode === 'litres') {
      const q = parseDecimal(quantityRaw)
      return q ? { label: 'Total', value: formatINR(fuelTotal(q, price)) } : null
    }
    const a = parseDecimal(amountRaw)
    return a ? { label: 'Fuel', value: `${formatNumber(litresForAmount(a, price), 3)} L` } : null
  }, [mode, priceRaw, quantityRaw, amountRaw])

  const odoValue = parseDecimal(odoRaw)
  const distanceSinceLast = latestFill && odoValue && odoValue > latestFill.odometerKm ? odoValue - latestFill.odometerKm : null

  const onSubmit = async (values: FuelFormOutput) => {
    if (inFlight.current) return // guard against double taps
    const problem = checkFuelEntryAgainstHistory(values, history)
    if (problem) {
      setError(problem.field, { message: problem.message }, { shouldFocus: true })
      return
    }
    inFlight.current = true
    try {
      await createEntry.mutateAsync({ ...values, id: entryId.current, motorcycleId: motorcycle.id })
      toast('Fill-up saved')
      navigate('/fuel', { replace: true })
    } catch (e) {
      if (e instanceof ValidationError && (e.field === 'odometerKm' || e.field === 'date')) {
        setError(e.field, { message: e.message }, { shouldFocus: true })
      } else {
        toast(e instanceof Error ? e.message : 'Could not save. Try again.', 'error')
      }
    } finally {
      inFlight.current = false
    }
  }

  const modeOptions = [
    { value: 'litres', label: 'Litres' },
    { value: 'amount', label: '₹ Amount' },
  ] as const

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Card className="space-y-4 p-4">
        <SegmentedControl<EntryMode>
          label="Enter fuel by"
          options={modeOptions}
          value={mode}
          onChange={(v) => setValue('mode', v, { shouldValidate: false })}
        />

        {mode === 'litres' ? (
          <Field label="Litres filled" error={errors.quantity?.message}>
            {(p) => (
              <Input {...p} {...register('quantity')} inputMode="decimal" autoComplete="off" placeholder="0.00" enterKeyHint="next" className="h-14 text-2xl font-semibold" />
            )}
          </Field>
        ) : (
          <Field label="Amount paid (₹)" error={errors.amount?.message}>
            {(p) => (
              <Input {...p} {...register('amount')} inputMode="decimal" autoComplete="off" placeholder="500" enterKeyHint="next" className="h-14 text-2xl font-semibold" />
            )}
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Price per litre (₹)" error={errors.pricePerLitre?.message}>
            {(p) => <Input {...p} {...register('pricePerLitre')} inputMode="decimal" autoComplete="off" placeholder="102.86" />}
          </Field>
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium text-muted-foreground">{preview?.label ?? (mode === 'litres' ? 'Total' : 'Fuel')}</span>
            <output aria-live="polite" className="tabular flex h-12 items-center rounded-md bg-muted px-3.5 text-[17px] font-semibold">
              {preview?.value ?? '—'}
            </output>
          </div>
        </div>
      </Card>

      <Card className="space-y-4 p-4">
        <Field
          label="Odometer (km)"
          error={errors.odometerKm?.message}
          hint={
            latestFill
              ? distanceSinceLast
                ? `+${formatKm(distanceSinceLast)} since last fill-up`
                : `Last fill-up at ${formatKm(latestFill.odometerKm)}`
              : undefined
          }
        >
          {(p) => (
            <Input
              {...p}
              {...register('odometerKm')}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              placeholder={latestFill ? String(latestFill.odometerKm + 250) : '12500'}
              enterKeyHint="done"
            />
          )}
        </Field>

        <ToggleRow
          title="Full tank"
          description="Filled until the nozzle clicked off. Needed for confirmed mileage."
          {...register('isFullTank')}
        />
      </Card>

      <details className="group rounded-lg border bg-card">
        <summary className="flex h-12 cursor-pointer list-none items-center justify-between px-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
          More details
          <span className="text-[13px] text-muted-foreground group-open:hidden">Date, station, notes</span>
        </summary>
        <div className="space-y-4 border-t p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" error={errors.date?.message}>
              {(p) => <Input {...p} {...register('date')} type="date" max={today} />}
            </Field>
            <Field label="Fuel type">
              {(p) => (
                <Select {...p} {...register('fuelType')}>
                  <option value="petrol">Petrol</option>
                  <option value="premium_petrol">Premium petrol</option>
                </Select>
              )}
            </Field>
          </div>
          <Field label="Fuel station" error={errors.station?.message}>
            {(p) => <Input {...p} {...register('station')} autoComplete="off" placeholder="e.g. Indian Oil, Koramangala" />}
          </Field>
          <ToggleRow
            title="Missed a fill-up before this"
            description="Skips mileage for this stretch so it isn’t overstated."
            {...register('missedPreviousFill')}
          />
          <Field label="Notes" error={errors.notes?.message}>
            {(p) => <Textarea {...p} {...register('notes')} rows={2} />}
          </Field>
        </div>
      </details>

      <div className="pb-safe sticky bottom-0 -mx-4 bg-gradient-to-t from-background from-70% to-transparent px-4 pt-4 md:static md:mx-0 md:bg-none md:px-0">
        <Button type="submit" size="lg" block loading={isSubmitting || createEntry.isPending}>
          Save fill-up
        </Button>
      </div>
    </form>
  )
}
