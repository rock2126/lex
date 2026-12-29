import { request } from '@/utils/request'

// 系统参数-详情
export async function getSystemInfo() {
  return request<API.Response<System.TimeSettingInfo>>('/api/trade-core/coreApi/systemSet/detail', {
    method: 'GET'
  })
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
  return request<API.Response<boolean>>('/api/trade-core/coreApi/systemSet/update', {
    method: 'POST',
    data: payload
  })
}
