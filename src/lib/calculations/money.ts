export function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals
  return Math.round((value + Number.EPSILON) * f) / f
}

/** Round to 2 decimal places (paise). */
export function roundMoney(value: number): number {
  return roundTo(value, 2)
}

/** total_amount = fuel_quantity * price_per_litre */
export function fuelTotal(quantityLitres: number, pricePerLitre: number): number {
  return roundMoney(quantityLitres * pricePerLitre)
}

/** Litres bought for a given amount (used by "pay by amount" entry). */
export function litresForAmount(amount: number, pricePerLitre: number): number {
  if (pricePerLitre <= 0) return 0
  return roundTo(amount / pricePerLitre, 3)
}
