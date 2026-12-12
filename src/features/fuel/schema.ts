import { z } from 'zod'
import { litresForAmount, roundTo } from '@/lib/calculations/money'
import { checkNumber, ISO_DATE } from '@/lib/validation'

export type EntryMode = 'litres' | 'amount'

/** Raw form state: numeric inputs stay strings so partial typing ("4.") works. */
export const fuelFormFields = z.object({
  mode: z.enum(['litres', 'amount']),
  pricePerLitre: z.string(),
  quantity: z.string(),
  amount: z.string(),
  odometerKm: z.string(),
  date: z.string(),
  isFullTank: z.boolean(),
  missedPreviousFill: z.boolean(),
  fuelType: z.enum(['petrol', 'premium_petrol']),
  station: z.string().max(80, 'Keep it under 80 characters'),
  notes: z.string().max(500, 'Keep it under 500 characters'),
})

export type FuelFormInput = z.input<typeof fuelFormFields>

export function createFuelFormSchema({ tankCapacityLitres, today }: { tankCapacityLitres: number; today: string }) {
  // Allow a little over nominal capacity (reserve + filler neck).
  const maxLitres = roundTo(tankCapacityLitres * 1.15, 1)

  return fuelFormFields.transform((v, ctx) => {
    const price = checkNumber(ctx, 'pricePerLitre', v.pricePerLitre, {
      label: 'the price per litre',
      min: 50,
      max: 300,
      maxDecimals: 2,
      unit: '₹/L',
    })
    let quantity: number | null = null
    if (v.mode === 'litres') {
      quantity = checkNumber(ctx, 'quantity', v.quantity, {
        label: 'litres filled',
        min: 0.1,
        max: maxLitres,
        maxDecimals: 3,
        unit: 'L',
      })
    } else {
      const amount = checkNumber(ctx, 'amount', v.amount, { label: 'the amount paid', min: 10, max: 50_000, maxDecimals: 2, unit: '₹' })
      if (amount !== null && price !== null) {
        quantity = litresForAmount(amount, price)
        if (quantity > maxLitres) {
          ctx.addIssue({ code: 'custom', path: ['amount'], message: `That’s ${quantity} L — more than this tank holds (${tankCapacityLitres} L)` })
          quantity = null
        }
      }
    }
    const odometerKm = checkNumber(ctx, 'odometerKm', v.odometerKm, { label: 'the odometer reading', min: 0, max: 999_999, integer: true, unit: 'km' })

    if (!ISO_DATE.test(v.date)) ctx.addIssue({ code: 'custom', path: ['date'], message: 'Choose a date' })
    else if (v.date > today) ctx.addIssue({ code: 'custom', path: ['date'], message: 'Date can’t be in the future' })

    if (price === null || quantity === null || odometerKm === null || ctx.issues.length > 0) return z.NEVER

    return {
      date: v.date,
      odometerKm,
      quantityLitres: quantity,
      pricePerLitre: price,
      isFullTank: v.isFullTank,
      missedPreviousFill: v.missedPreviousFill,
      fuelType: v.fuelType,
      station: v.station.trim() || null,
      notes: v.notes.trim() || null,
    }
  })
}

export type FuelFormOutput = z.output<ReturnType<typeof createFuelFormSchema>>
