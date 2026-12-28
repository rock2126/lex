import dayjs, { type Dayjs } from 'dayjs'

import type { CustomerActivity, CustomerDistribution } from '@/services/api/crm/insights'

export function completeTrend(start: Dayjs, end: Dayjs, rows: CustomerActivity[]) {
  const days = end.startOf('day').diff(start.startOf('day'), 'day') + 1
  if (days < 1 || days > 366 || !Number.isInteger(days)) return []
  const values = new Map(rows.map((item) => [item.day, item]))
  return Array.from({ length: days }, (_, i) => {
    const day = start.add(i, 'day').format('YYYY-MM-DD')
    return values.get(day) ?? { day, registrations: 0, openingCustomers: 0, tradingCustomers: 0 }
  })
}

export function distribution(rows: CustomerDistribution[], total: number, other: string, unknown: string) {
  const top = rows.slice(0, 8).map(({ label, customers }) => ({ label: label || unknown, customers }))
  const rest = total - top.reduce((sum, v) => sum + v.customers, 0)
  if (rest > 0) top.push({ label: other, customers: rest })
  return top.map((item) => ({ ...item, percent: total ? Number(((100 * item.customers) / total).toFixed(2)) : 0 }))
}
