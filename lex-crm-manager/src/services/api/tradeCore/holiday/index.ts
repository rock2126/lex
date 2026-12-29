import qs from 'qs'

import { request } from '@/utils/request'

const HOLIDAY_ORDER_STORAGE_KEY = 'lex_crm_holiday_priority_order_v1'

export function readStoredHolidayOrder(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return []
  try {
    const raw = window.localStorage.getItem(HOLIDAY_ORDER_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.map((id) => String(id)) : []
  } catch {
    return []
  }
}

export function writeStoredHolidayOrder(ids: string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(HOLIDAY_ORDER_STORAGE_KEY, JSON.stringify(ids.map((id) => String(id))))
  } catch {
    // Ignore storage errors.
  }
}

// 假期日历-新增或修改
export async function submitHoliday(body: Holiday.SubmitHolidayParams) {
  return request<API.Response>(`/api/trade-core/coreApi/holiday/submit`, {
    method: 'POST',
    data: body
  })
}

// 假期日历-启用/禁用切换
export async function toggleHolidayStatus(item: Holiday.HolidayPageListItem, nextStatus: API.Status) {
  return submitHoliday({
    id: item.id,
    startTime: item.startTime,
    endTime: item.endTime,
    describeInfo: item.describeInfo,
    symbols: item.symbols,
    repeatYear: Boolean(item.repeatYear),
    status: nextStatus,
    ...(typeof item.sortOrder === 'number' ? { sortOrder: item.sortOrder } : {})
  })
}

// 假期日历-保存优先级顺序（持久化本地顺序并同步规则排序字段）
export async function reorderHolidays(orderedItems: Holiday.HolidayPageListItem[]) {
  const orderedIds = orderedItems.map((item) => String(item.id ?? '')).filter(Boolean)
  writeStoredHolidayOrder(orderedIds)
  return {
    success: true,
    data: orderedIds
  }
}

// 交易品种组-删除
export async function removeHoliday(body: { ids: string }) {
  return request<API.Response>(`/api/trade-core/coreApi/holiday/remove?${qs.stringify(body)}`, {
    method: 'POST'
  })
}

// 假期日历-分页
export async function getHolidayPageList(params?: API.PageParam) {
  const res = await request<API.Response<API.PageResult<Holiday.HolidayPageListItem>>>('/api/trade-core/coreApi/holiday/list', {
    method: 'GET',
    params
  })
  if (res?.success && Array.isArray(res.data?.records)) {
    const storedOrder = readStoredHolidayOrder()
    if (storedOrder.length > 0) {
      const rank = new Map<string, number>()
      storedOrder.forEach((id, index) => rank.set(id, index))
      res.data.records = [...res.data.records].sort((a, b) => {
        const ra = rank.has(String(a.id ?? '')) ? (rank.get(String(a.id ?? '')) as number) : Number.MAX_SAFE_INTEGER
        const rb = rank.has(String(b.id ?? '')) ? (rank.get(String(b.id ?? '')) as number) : Number.MAX_SAFE_INTEGER
        return ra - rb
      })
    }
  }
  return res
}

// 假期日历-详情
export async function getHolidayDetail(params: API.IdParam) {
  return request<API.Response<Holiday.HolidayPageListItem>>('/api/trade-core/coreApi/holiday/detail', {
    method: 'GET',
    params
  })
}

// 假期日历-判断品种当前是否在假期及未来假期窗口
export async function getSymbolIsHoliday(params: { symbols: string }) {
  return request<API.Response<Record<string, Holiday.SymbolHolidayStatus>>>(`/api/trade-core/coreApi/holiday/symbolIsHoliday`, {
    method: 'GET',
    skipErrorHandler: true,
    params
  })
}
