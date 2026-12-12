import { z } from 'zod'
import { checkNumber, ISO_DATE } from '@/lib/validation'
import type { Motorcycle } from '@/types/domain'

export const motorcycleFormFields = z.object({
  name: z.string().max(40, 'Keep it under 40 characters'),
  make: z.string().trim().min(1, 'Enter the make').max(40, 'Keep it under 40 characters'),
  model: z.string().trim().min(1, 'Enter the model').max(60, 'Keep it under 60 characters'),
  year: z.string(),
  registrationNumber: z.string(),
  fuelTankCapacityLitres: z.string(),
  initialOdometerKm: z.string(),
  colour: z.string().max(40, 'Keep it under 40 characters'),
  purchaseDate: z.string(),
  isPrimary: z.boolean(),
})

export type MotorcycleFormInput = z.input<typeof motorcycleFormFields>

/** Upper-cases and collapses spacing: "ka01 mx  4821" -> "KA01 MX 4821". */
export function normaliseRegistration(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').trim()
}

export function createMotorcycleFormSchema({ today }: { today: string }) {
  const currentYear = Number(today.slice(0, 4))
  return motorcycleFormFields.transform((v, ctx) => {
    const year = checkNumber(ctx, 'year', v.year, { label: 'the model year', min: 1950, max: currentYear + 1, integer: true })
    const tank = checkNumber(ctx, 'fuelTankCapacityLitres', v.fuelTankCapacityLitres, {
      label: 'the tank capacity',
      min: 1,
      max: 50,
      maxDecimals: 2,
      unit: 'L',
    })
    const odometer = v.initialOdometerKm.trim()
      ? checkNumber(ctx, 'initialOdometerKm', v.initialOdometerKm, { label: 'the odometer', min: 0, max: 999_999, integer: true, unit: 'km' })
      : 0

    const registrationNumber = normaliseRegistration(v.registrationNumber)
    const regChars = registrationNumber.replace(/[^A-Z0-9]/g, '')
    if (!regChars) ctx.addIssue({ code: 'custom', path: ['registrationNumber'], message: 'Enter the registration number' })
    else if (regChars.length < 4 || registrationNumber.length > 20)
      ctx.addIssue({ code: 'custom', path: ['registrationNumber'], message: 'Enter a valid registration, e.g. KA 01 AB 1234' })

    if (v.purchaseDate) {
      if (!ISO_DATE.test(v.purchaseDate)) ctx.addIssue({ code: 'custom', path: ['purchaseDate'], message: 'Choose a valid date' })
      else if (v.purchaseDate > today) ctx.addIssue({ code: 'custom', path: ['purchaseDate'], message: 'Date can’t be in the future' })
    }

    if (year === null || tank === null || odometer === null || ctx.issues.length > 0) return z.NEVER

    const model = v.model.trim()
    return {
      name: v.name.trim() || model,
      make: v.make.trim(),
      model,
      year,
      registrationNumber,
      fuelTankCapacityLitres: tank,
      initialOdometerKm: odometer,
      colour: v.colour.trim(),
      purchaseDate: v.purchaseDate || null,
      isPrimary: v.isPrimary,
    } satisfies Omit<Motorcycle, 'id'>
  })
}

export type MotorcycleFormOutput = z.output<ReturnType<typeof createMotorcycleFormSchema>>

export function toMotorcycleFormValues(m: Motorcycle | undefined, isFirst: boolean): MotorcycleFormInput {
  return m
    ? {
        name: m.name,
        make: m.make,
        model: m.model,
        year: String(m.year),
        registrationNumber: m.registrationNumber,
        fuelTankCapacityLitres: String(m.fuelTankCapacityLitres),
        initialOdometerKm: String(m.initialOdometerKm),
        colour: m.colour,
        purchaseDate: m.purchaseDate ?? '',
        isPrimary: m.isPrimary,
      }
    : {
        name: '',
        make: '',
        model: '',
        year: '',
        registrationNumber: '',
        fuelTankCapacityLitres: '',
        initialOdometerKm: '',
        colour: '',
        purchaseDate: '',
        isPrimary: isFirst,
      }
}
