export function isValidStopPrice(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false
  const num = Number(value)
  return Number.isFinite(num) && num > 0
}

export function normalizeStopPriceInput(value: unknown): string | number {
  return isValidStopPrice(value) ? (value as string | number) : ''
}

export function formatStopPrice(value: unknown, formatter: (val: string | number) => string | number, fallback = '--'): string {
  if (!isValidStopPrice(value)) return fallback
  return String(formatter(value as string | number))
}
