import { parseISODate } from './date'

const LOCALE = 'en-IN'

const inr = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })
const inrWhole = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrCompact = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const num = new Intl.NumberFormat(LOCALE)

export const formatINR = (v: number) => inr.format(v)
export const formatINRWhole = (v: number) => inrWhole.format(v)
export const formatINRCompact = (v: number) => inrCompact.format(v)
export const formatNumber = (v: number, digits = 0) =>
  new Intl.NumberFormat(LOCALE, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(v)
export const formatKm = (v: number) => `${num.format(Math.round(v))} km`
export const formatLitres = (v: number) => `${formatNumber(v, 2)} L`
export const formatKmpl = (v: number) => `${formatNumber(v, 1)} km/L`

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return parseISODate(iso).toLocaleDateString(LOCALE, opts)
}

export function formatShortDate(iso: string) {
  return formatDate(iso, { day: 'numeric', month: 'short' })
}

export function formatMonth(monthKey: string, style: 'short' | 'long' = 'short') {
  return parseISODate(`${monthKey}-01`).toLocaleDateString(LOCALE, { month: style })
}

export function relativeDay(iso: string, today: string): string {
  const diff = Math.round((parseISODate(today).getTime() - parseISODate(iso).getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff > 1 && diff < 7) return `${diff} days ago`
  return formatDate(iso, { day: 'numeric', month: 'short' })
}
