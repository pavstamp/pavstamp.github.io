/** Nota × 10 (inteiro do motor) → "7,4" / "7.4". */
export function formatRating(ratingTimesTen: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ratingTimesTen / 10);
}

/** xG × 100 → "1,37". */
export function formatXg(xgTimesHundred: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(xgTimesHundred / 100);
}
