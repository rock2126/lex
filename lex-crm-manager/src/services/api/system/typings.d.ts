declare namespace System {
  type WeekdayKey = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'

  type TimeSubSession = {
    start: string
    end: string
  }

  type DailyScheduleItem = {
    day: WeekdayKey
    sessions: TimeSubSession[]
  }

  type WeeklySchedule = Record<WeekdayKey, TimeSubSession[]>

  type TimeSettingInfo = {
    /** 交易系统时区 e.g. 'GMT+8' or 'UTC+08:00' */
    timeZone: string
    /** 保留字段（夏令时暂不实现，后端 @NotBlank 校验需要保留透传） */
    daylightTime?: string | boolean
    /** 保留字段（日结暂不实现，与每日行情初始化时间兼容透传） */
    daily?: string
    /** 每日行情初始化时间 HH:mm */
    dailyInitTime?: string
    /** 周日至周六每日工作时段配置 */
    weeklySchedule?: WeeklySchedule
  }

  type UpdateSystemSetParams = {
    timeZone: string
    daylightTime: string
    daily: string
    dailyInitTime?: string
    weeklySchedule?: WeeklySchedule
  }
}
