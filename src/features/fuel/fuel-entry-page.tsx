import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, SearchX, Trash2 } from 'lucide-react'
import { TaskHeader } from '@/components/layout/page-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea, ToggleRow } from '@/components/ui/form-controls'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useToast } from '@/components/ui/toast'
import { useBikeData } from '@/hooks/use-bike-data'
import { fuelTotal, litresForAmount, sortByOdometer } from '@/lib/calculations'
import { todayISO } from '@/lib/date'
import { formatDate, formatINR, formatKm, formatNumber } from '@/lib/format'
import { parseDecimal } from '@/lib/validation'
import { createId } from '@/lib/utils'
import { ValidationError } from '@/services'
import { useCreateFuelEntry, useDeleteFuelEntry, useUpdateFuelEntry } from '@/services/queries'
import type { FuelEntry, Motorcycle } from '@/types/domain'
import { MileagePreview } from './components/mileage-preview'
import { assessFuelEntry, describeMileageImpact, mileageImpact, withEntryRemoved, withEntryUpserted } from './logic'
import { createFuelFormSchema, type EntryMode, type FuelFormInput, type FuelFormOutput } from './schema'

/** Add (`/fuel/new`) or edit (`/fuel/:id/edit`) a fill-up. */
export default function FuelEntryPage() {
  const { id } = useParams()
  const { motorcycle, fuel, isLoading, error, refetch } = useBikeData()
  const existing = id ? fuel.find((f) => f.id === id) : undefined
  const title = id ? 'Edit fill-up' : 'Add fuel'

  let body
  if (error) body = <ErrorState message={error.message} onRetry={refetch} />
  else if (isLoading || !motorcycle)
    body = (
      <div className="space-y-4">
        <Skeleton className="h-48" />
        <Skeleton className="h-32" />
      </div>
    )
  else if (id && !existing)
    body = (
      <Card>
        <EmptyState
          icon={SearchX}
          title="Fill-up not found"
          description="It may have been deleted, or it belongs to another motorcycle."
          action={<Link to="/fuel" className={buttonVariants()}>Back to fuel</Link>}
        />
      </Card>
    )
  // key: switching between records remounts the form with fresh defaults.
  else body = <FuelForm key={existing?.id ?? 'new'} motorcycle={motorcycle} history={fuel} existing={existing} />

  return (
    <>
      <TaskHeader title={title} />
      {body}
    </>
  )
}

function FuelForm({ motorcycle, history, existing }: { motorcycle: Motorcycle; history: FuelEntry[]; existing?: FuelEntry }) {
  const navigate = useNavigate()
  const toast = useToast()
  const createEntry = useCreateFuelEntry()
  const updateEntry = useUpdateFuelEntry()
  const inFlight = useRef(false)
  // One id per form: a retried save after a network error is stored at most once.
  const entryId = useRef(existing?.id ?? createId())
  const today = todayISO()
  const isEdit = !!existing

  const others = useMemo(() => history.filter((f) => f.id !== existing?.id), [history, existing?.id])
  const latestOther = useMemo(() => sortByOdometer(others).at(-1), [others])
  const prefill = existing ?? latestOther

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
      pricePerLitre: prefill ? prefill.pricePerLitre.toFixed(2) : '',
      quantity: existing ? String(existing.quantityLitres) : '',
      amount: '',
      odometerKm: existing ? String(existing.odometerKm) : '',
      date: existing?.date ?? today,
      isFullTank: existing?.isFullTank ?? true,
      missedPreviousFill: existing?.missedPreviousFill ?? false,
      fuelType: prefill?.fuelType ?? 'petrol',
      station: prefill?.station ?? '',
      notes: existing?.notes ?? '',
    },
  })

  const [mode, priceRaw, quantityRaw, amountRaw, odoRaw, date, isFullTank, missedPreviousFill] = useWatch({
    control,
    name: ['mode', 'pricePerLitre', 'quantity', 'amount', 'odometerKm', 'date', 'isFullTank', 'missedPreviousFill'],
  })

  const price = parseDecimal(priceRaw)
  const amount = parseDecimal(amountRaw)
  const litres = mode === 'litres' ? parseDecimal(quantityRaw) : price && amount ? litresForAmount(amount, price) : null
  const odometerKm = parseDecimal(odoRaw)

  // Live preview of the computed side of the transaction.
  const preview = !price || !litres
    ? null
    : mode === 'litres'
      ? { label: 'Total', value: formatINR(fuelTotal(litres, price)) }
      : { label: 'Fuel', value: `${formatNumber(litres, 3)} L` }

  // Run the engine on what has been typed so far: errors, warnings, this entry's
  // mileage and (when editing) how the change moves the average.
  const live = useMemo(() => {
    if (odometerKm === null || !Number.isInteger(odometerKm) || !litres) return null
    const candidate = { date, odometerKm, quantityLitres: litres, isFullTank, missedPreviousFill }
    const assessment = assessFuelEntry(candidate, {
      history,
      initialOdometerKm: motorcycle.initialOdometerKm,
      tankCapacityLitres: motorcycle.fuelTankCapacityLitres,
      editingId: existing?.id,
    })
    const editImpact =
      existing && !assessment.error
        ? describeMileageImpact(mileageImpact(history, withEntryUpserted(history, { ...existing, ...candidate })))
        : null
    return { assessment, editImpact }
  }, [history, motorcycle, existing, date, odometerKm, litres, isFullTank, missedPreviousFill])
  const assessment = live?.assessment

  // Nearest fill-up below the typed reading, for the "+N km" hint.
  const previousFill = useMemo(() => {
    const sorted = sortByOdometer(others)
    return odometerKm ? sorted.filter((f) => f.odometerKm < odometerKm).at(-1) : sorted.at(-1)
  }, [others, odometerKm])

  const odometerHint = previousFill
    ? odometerKm && odometerKm > previousFill.odometerKm
      ? `+${formatKm(odometerKm - previousFill.odometerKm)} since ${formatDate(previousFill.date, { day: 'numeric', month: 'short' })}`
      : `Previous fill-up at ${formatKm(previousFill.odometerKm)}`
    : `Bike added at ${formatKm(motorcycle.initialOdometerKm)}`

  const saving = isSubmitting || createEntry.isPending || updateEntry.isPending

  const onSubmit = async (values: FuelFormOutput) => {
    if (inFlight.current) return // guard against double taps
    const check = assessFuelEntry(values, {
      history,
      initialOdometerKm: motorcycle.initialOdometerKm,
      editingId: existing?.id,
    })
    if (check.error) {
      setError(check.error.field, { message: check.error.message }, { shouldFocus: true })
      return
    }
    inFlight.current = true
    try {
      if (isEdit) {
        await updateEntry.mutateAsync({ id: existing.id, input: values })
        toast('Fill-up updated')
      } else {
        await createEntry.mutateAsync({ ...values, id: entryId.current, motorcycleId: motorcycle.id })
        toast('Fill-up saved')
      }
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
        <Field label="Odometer (km)" error={errors.odometerKm?.message} hint={odometerHint}>
          {(p) => (
            <Input
              {...p}
              {...register('odometerKm')}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              placeholder={latestOther ? String(latestOther.odometerKm + 250) : String(motorcycle.initialOdometerKm || 12500)}
              enterKeyHint="done"
            />
          )}
        </Field>

        <ToggleRow
          title="Full tank"
          description="Filled until the nozzle clicked off. Needed for confirmed mileage."
          {...register('isFullTank')}
        />

        {assessment && !assessment.error && <MileagePreview insight={assessment.insight} />}
        {assessment?.error && !errors.odometerKm && (
          <p role="alert" className="text-[13px] font-medium text-danger">
            {assessment.error.message}
          </p>
        )}
        {assessment?.warnings.map((w) => (
          <p key={w} className="flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-[13px] text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {w}
          </p>
        ))}
      </Card>

      <details className="group rounded-lg border bg-card" open={isEdit || undefined}>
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

      {isEdit && <DeleteFillUp entry={existing} history={history} disabled={saving} />}

      <div className="pb-safe sticky bottom-0 -mx-4 bg-gradient-to-t from-background from-70% to-transparent px-4 pt-4 md:static md:mx-0 md:bg-none md:px-0">
        {live?.editImpact && (
          <p className="mb-2 text-center text-[12px] text-muted-foreground" aria-live="polite">
            {live.editImpact}
          </p>
        )}
        <Button type="submit" size="lg" block loading={saving}>
          {isEdit ? 'Save changes' : 'Save fill-up'}
        </Button>
      </div>
    </form>
  )
}

function DeleteFillUp({ entry, history, disabled }: { entry: FuelEntry; history: FuelEntry[]; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()
  const del = useDeleteFuelEntry(entry.motorcycleId)

  const consequences = useMemo(() => {
    const { entries, gapMovedToId } = withEntryRemoved(history, entry.id)
    const impact = describeMileageImpact(mileageImpact(history, entries))
    const next = gapMovedToId ? history.find((f) => f.id === gapMovedToId) : undefined
    return [
      impact,
      next && `The “missed a fill-up” mark moves to the fill-up on ${formatDate(next.date)}.`,
    ].filter((x): x is string => !!x)
  }, [history, entry.id])

  const confirm = async () => {
    try {
      await del.mutateAsync(entry.id)
      toast('Fill-up deleted')
      navigate('/fuel', { replace: true })
    } catch (e) {
      setOpen(false)
      toast(e instanceof Error ? e.message : 'Could not delete. Try again.', 'error')
    }
  }

  return (
    <>
      <Button variant="danger" block onClick={() => setOpen(true)} disabled={disabled}>
        <Trash2 className="size-4" aria-hidden /> Delete fill-up
      </Button>
      <ConfirmDialog
        open={open}
        title="Delete this fill-up?"
        description={
          <div className="space-y-2">
            <p>
              {formatNumber(entry.quantityLitres, 2)} L on {formatDate(entry.date)} at {formatKm(entry.odometerKm)}. This can’t be undone.
            </p>
            {consequences.map((c) => (
              <p key={c} className="text-foreground">{c}</p>
            ))}
          </div>
        }
        confirmLabel="Delete"
        destructive
        loading={del.isPending}
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
      />
    </>
  )
}
