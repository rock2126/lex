import { request } from '@/utils/request'

const TIME_SETTING_EXT_STORAGE_KEY = 'vts_crm_system_time_ext_v1'

type StoredTimeSettingExtension = {
  dailyInitTime?: string
  weeklySchedule?: System.WeeklySchedule
  updatedAt?: string
}

function readStoredTimeExtension(): StoredTimeSettingExtension | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(TIME_SETTING_EXT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredTimeSettingExtension
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function writeStoredTimeExtension(ext: StoredTimeSettingExtension): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(TIME_SETTING_EXT_STORAGE_KEY, JSON.stringify({ ...ext, updatedAt: new Date().toISOString() }))
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

// 系统参数-详情
export async function getSystemInfo() {
  const res = await request<API.Response<System.TimeSettingInfo>>('/api/trade-core/coreApi/systemSet/detail', {
    method: 'GET'
  })
  if (res?.success && res.data) {
    const ext = readStoredTimeExtension()
    res.data = {
      ...res.data,
      dailyInitTime: res.data.dailyInitTime || res.data.daily || ext?.dailyInitTime || '00:00',
      weeklySchedule: res.data.weeklySchedule || ext?.weeklySchedule
    }
  }
  return res
}

// 系统参数-修改（显式点击【应用】后生效）
export async function updateSystemSet(body: System.UpdateSystemSetParams) {
  const payload: System.UpdateSystemSetParams = {
    timeZone: body.timeZone,
    daylightTime: body.daylightTime || 'false',
    daily: body.daily || body.dailyInitTime || '00:00',
    ...(body.dailyInitTime ? { dailyInitTime: body.dailyInitTime } : {}),
    ...(body.weeklySchedule ? { weeklySchedule: body.weeklySchedule } : {})
  }
  const res = await request<API.Response<System.TimeSettingInfo>>('/api/trade-core/coreApi/systemSet/update', {
    method: 'POST',
    data: payload
  })
  if (res?.success) {
    writeStoredTimeExtension({
      dailyInitTime: payload.dailyInitTime || payload.daily,
      weeklySchedule: payload.weeklySchedule
    })
  }
  return res
}
