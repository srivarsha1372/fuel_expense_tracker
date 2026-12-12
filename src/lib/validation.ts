import type { RefinementCtx } from 'zod'

/** Parse a user-typed decimal (accepts a comma as decimal separator). Returns null if invalid. */
export function parseDecimal(raw: string): number | null {
  const s = raw.trim().replace(/,/g, '.')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

export function decimalPlaces(raw: string): number {
  return raw.trim().replace(/,/g, '.').split('.')[1]?.length ?? 0
}

/** Validates a numeric string field and reports a field-level issue. Returns the number or null. */
export function checkNumber(
  ctx: RefinementCtx,
  path: string,
  raw: string,
  opts: { label: string; min: number; max: number; integer?: boolean; maxDecimals?: number; unit?: string },
): number | null {
  if (!raw.trim()) {
    ctx.addIssue({ code: 'custom', path: [path], message: `Enter ${opts.label}` })
    return null
  }
  const n = parseDecimal(raw)
  if (n === null) {
    ctx.addIssue({ code: 'custom', path: [path], message: 'Enter a valid number' })
    return null
  }
  if (opts.integer && !Number.isInteger(n)) {
    ctx.addIssue({ code: 'custom', path: [path], message: 'Use whole numbers only' })
    return null
  }
  if (opts.maxDecimals !== undefined && decimalPlaces(raw) > opts.maxDecimals) {
    ctx.addIssue({ code: 'custom', path: [path], message: `Use at most ${opts.maxDecimals} decimal places` })
    return null
  }
  const unit = opts.unit ? ` ${opts.unit}` : ''
  if (n < opts.min || n > opts.max) {
    ctx.addIssue({
      code: 'custom',
      path: [path],
      message: `Must be between ${opts.min.toLocaleString('en-IN')} and ${opts.max.toLocaleString('en-IN')}${unit}`,
    })
    return null
  }
  return n
}

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
