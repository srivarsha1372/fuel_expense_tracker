/**
 * DEVELOPMENT-ONLY mock data for Phase 1 UI work. Generated deterministically
 * relative to today so screens always look current. Remove once Supabase is wired.
 */
import type { Expense, ExpenseCategory, FuelEntry, MaintenanceReminder, Motorcycle } from '@/types/domain'
import { addDays, todayISO } from '@/lib/date'
import { fuelTotal, litresForAmount, roundTo } from '@/lib/calculations/money'

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SeedData {
  motorcycles: Motorcycle[]
  fuel: FuelEntry[]
  expenses: Expense[]
  reminders: MaintenanceReminder[]
}

const STATIONS = [
  'Indian Oil, Koramangala',
  'HP, Indiranagar',
  'Bharat Petroleum, HSR Layout',
  'Shell, Outer Ring Road',
  'Indian Oil, Hosur Road',
]

interface BikeProfile {
  bike: Motorcycle
  kmPerLitre: number
  dailyKm: number
  fillEveryDays: [number, number]
  seed: number
}

const PROFILES: BikeProfile[] = [
  {
    bike: {
      id: '7b1f0a52-3c1e-4d8a-9f61-2a0c5e8b1d01',
      name: 'Classic 350',
      make: 'Royal Enfield',
      model: 'Classic 350',
      year: 2023,
      registrationNumber: 'KA 01 MX 4821',
      fuelTankCapacityLitres: 13,
      initialOdometerKm: 8420,
      colour: 'Signals Marsh Grey',
      purchaseDate: '2023-04-18',
      isPrimary: true,
    },
    kmPerLitre: 34,
    dailyKm: 38,
    fillEveryDays: [6, 9],
    seed: 42,
  },
  {
    bike: {
      id: '7b1f0a52-3c1e-4d8a-9f61-2a0c5e8b1d02',
      name: 'Pulsar NS200',
      make: 'Bajaj',
      model: 'Pulsar NS200',
      year: 2021,
      registrationNumber: 'KA 05 HJ 7314',
      fuelTankCapacityLitres: 12,
      initialOdometerKm: 21950,
      colour: 'Metallic Pearl White',
      purchaseDate: '2021-09-02',
      isPrimary: false,
    },
    kmPerLitre: 37,
    dailyKm: 14,
    fillEveryDays: [12, 18],
    seed: 7,
  },
]

const isoNow = () => new Date().toISOString()

/** Simulates tank level so full-tank-to-full-tank mileage comes out realistic. */
function generateFuel(p: BikeProfile, startDate: string, endDate: string, rand: () => number): FuelEntry[] {
  const out: FuelEntry[] = []
  const capacity = p.bike.fuelTankCapacityLitres
  let date = startDate
  let odo = p.bike.initialOdometerKm
  let level = capacity * 0.25
  let price = 102.4
  let n = 0
  while (date <= endDate) {
    n++
    if (n > 1) {
      const gapDays = p.fillEveryDays[0] + Math.floor(rand() * (p.fillEveryDays[1] - p.fillEveryDays[0] + 1))
      const efficiency = p.kmPerLitre * (0.9 + rand() * 0.16)
      const maxKm = (level - 1) * efficiency
      const km = Math.round(Math.min(maxKm, p.dailyKm * gapDays * (0.8 + rand() * 0.4)))
      odo += km
      level -= km / efficiency
      date = addDays(date, gapDays)
      if (date > endDate) break
    }
    // Price drifts by a few paise between fills.
    price = roundTo(Math.min(106.5, Math.max(101.2, price + (rand() - 0.45) * 0.6)), 2)
    const partial = n > 1 && rand() < 0.18 && level > 2
    const quantity = partial
      ? Math.min(litresForAmount(rand() < 0.6 ? 500 : 300, price), roundTo(capacity - level, 3))
      : roundTo(capacity - level, 2)
    level += quantity
    out.push({
      id: `${p.bike.id.slice(0, 8)}-f${String(n).padStart(4, '0')}`,
      motorcycleId: p.bike.id,
      date,
      odometerKm: odo,
      quantityLitres: quantity,
      pricePerLitre: price,
      totalAmount: fuelTotal(quantity, price),
      isFullTank: !partial,
      missedPreviousFill: false,
      fuelType: rand() < 0.1 ? 'premium_petrol' : 'petrol',
      station: STATIONS[Math.floor(rand() * STATIONS.length)] ?? null,
      notes: null,
      createdAt: isoNow(),
    })
  }
  return out
}

function expense(
  bike: Motorcycle,
  n: number,
  date: string,
  category: ExpenseCategory,
  title: string,
  amount: number,
  extra: Partial<Expense> = {},
): Expense {
  return {
    id: `${bike.id.slice(0, 8)}-x${String(n).padStart(4, '0')}`,
    motorcycleId: bike.id,
    date,
    category,
    title,
    amount,
    odometerKm: null,
    vendor: null,
    notes: null,
    createdAt: isoNow(),
    ...extra,
  }
}

function odoAt(fuel: FuelEntry[], date: string): number | null {
  return fuel.filter((f) => f.date <= date).at(-1)?.odometerKm ?? null
}

export function createSeedData(today = todayISO()): SeedData {
  const start = addDays(today, -240)
  const result: SeedData = { motorcycles: [], fuel: [], expenses: [], reminders: [] }

  for (const p of PROFILES) {
    const rand = mulberry32(p.seed)
    const fuel = generateFuel(p, start, addDays(today, -1), rand)
    const bike = p.bike
    let n = 0
    const ex: Expense[] = []
    const at = (offset: number) => addDays(start, offset)

    if (bike.isPrimary) {
      ex.push(
        expense(bike, ++n, at(12), 'service', 'General service + engine oil', 2480, {
          vendor: 'RE Service Centre, Koramangala',
          odometerKm: odoAt(fuel, at(12)),
        }),
        expense(bike, ++n, at(40), 'accessories', 'Quad-lock phone mount', 1899, { vendor: 'Amazon' }),
        expense(bike, ++n, at(63), 'insurance', 'Comprehensive insurance renewal', 3456, { vendor: 'ICICI Lombard' }),
        expense(bike, ++n, at(95), 'tyres', 'Rear tyre - CEAT Zoom Rad', 3350, {
          vendor: 'Tyre World',
          odometerKm: odoAt(fuel, at(95)),
        }),
        expense(bike, ++n, at(120), 'parts', 'Chain sprocket kit', 2150, { vendor: 'RE Service Centre, Koramangala' }),
        expense(bike, ++n, at(132), 'service', 'Periodic service (3rd)', 1980, {
          vendor: 'RE Service Centre, Koramangala',
          odometerKm: odoAt(fuel, at(132)),
        }),
        expense(bike, ++n, at(170), 'registration', 'PUC certificate', 100, { vendor: 'PUC Centre, HSR' }),
        expense(bike, ++n, at(205), 'repair', 'Clutch cable replacement', 650, { vendor: 'Sri Ganesh Motors' }),
        expense(bike, ++n, at(226), 'parts', 'Brake pads (front)', 890, { vendor: 'Sri Ganesh Motors' }),
      )
      for (let d = 5; d < 240; d += 30) ex.push(expense(bike, ++n, at(d), 'washing', 'Foam wash', 200))
      for (let d = 9; d < 240; d += 17)
        ex.push(expense(bike, ++n, at(d), 'parking_toll', rand() < 0.5 ? 'Mall parking' : 'NICE Road toll', rand() < 0.5 ? 40 : 75))
    } else {
      ex.push(
        expense(bike, ++n, at(30), 'service', 'Periodic service', 1650, {
          vendor: 'Bajaj Service, BTM',
          odometerKm: odoAt(fuel, at(30)),
        }),
        expense(bike, ++n, at(150), 'insurance', 'Third-party insurance', 1150, { vendor: 'Acko' }),
        expense(bike, ++n, at(190), 'washing', 'Wash and polish', 250),
      )
    }

    const lastOdo = fuel.at(-1)?.odometerKm ?? bike.initialOdometerKm
    const reminderBase = (id: string, title: string, km: number | null, months: number | null, doneDaysAgo: number, doneKmAgo: number): MaintenanceReminder => ({
      id: `${bike.id.slice(0, 8)}-${id}`,
      motorcycleId: bike.id,
      title,
      intervalKm: km,
      intervalMonths: months,
      lastDoneDate: addDays(today, -doneDaysAgo),
      lastDoneOdometerKm: lastOdo - doneKmAgo,
    })

    result.reminders.push(
      reminderBase('r1', 'Engine oil change', 3000, 6, 108, 2780),
      reminderBase('r2', 'Chain clean & lube', 500, null, 20, 620),
      reminderBase('r3', 'Air filter', 10000, 12, 140, 4100),
      reminderBase('r4', 'PUC certificate', null, 6, 70, 0),
      reminderBase('r5', 'Insurance renewal', null, 12, 177, 0),
    )
    result.motorcycles.push(bike)
    result.fuel.push(...fuel)
    result.expenses.push(...ex)
  }

  return result
}
