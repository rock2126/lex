declare namespace Version {
  /**
   * 设备类型 (ios, android)
   */
  type Device = 'ios' | 'android'
  /**
   * 更新状态（mandatory_update: 强制更新, update_prompt: 更新提示/普通更新, no_update_prompt: 不提示更新）
   */
  type Status = 'mandatory_update' | 'update_prompt' | 'no_update_prompt'
  /**
   * 推送方式（immediate: 立即推送, scheduled: 定时推送）
   */
  type PushMode = 'immediate' | 'scheduled'
  /**
   * 推送状态（pending: 待推送, pushed: 已推送, deleted: 已删除）
   */
  type PushStatus = 'pending' | 'pushed' | 'deleted'
  /**
   * 统计时间范围
   */
  type AnalyticsRange = '24h' | '7d' | '30d' | 'all'

  type VersionCoverageEntry = {
    version: string
    deviceCount: number
  }

  type VersionUpdateEvent = {
    timestampMs: number
    fromVersionId?: string
    toVersionId: string
    count: number
  }

  type VersionAnalyticsResponse = {
    totalDevices: number
    updatedDevices: number
    crossVersionUpdatedDevices: number
    coverage: VersionCoverageEntry[]
    progressEvents: VersionUpdateEvent[]
    isEstimated?: boolean
  }

  // 版本-列表-参数
  type VersionItemParams = {
    abControl?: string
    blockedRegions?: string
    channelNumber?: string
    createdUser?: string
    createTime?: string
    current?: number
    device?: string
    downloadUrl?: string
    id?: string | number
    name?: string
    platform?: string
    remark?: string
    size?: number
    status?: string | number
    updateContent?: string
    updatedUser?: string
    updateTime?: string
    versionNumber?: string
  }

  // 版本-列表项
  type VersionItem = {
    abControl?: boolean
    blockedRegions?: string
    blockedRegionsName?: string
    channelNumber?: string
    createdUser?: string
    createTime?: string
    device?: Device
    downloadUrl?: string
    id?: string | number
    /** 数值型版本ID（用于强更/版本高低比较） */
    versionId?: string | number
    name?: string
    platform?: string
    remark?: string
    status?: Status | number
    updateContent?: string
    updatedUser?: string
    updateTime?: string
    versionNumber?: string
    /** 推送模式 */
    pushMode?: PushMode
    /** 推送状态 */
    pushStatus?: PushStatus
    /** 推送/定时推送时间 */
    pushTime?: string
  }

  // 版本-新增/更新
  type SubmitVersionParams = {
    abControl?: boolean
    blockedRegions?: string
    channelNumber?: string
    createdUser?: string
    createTime?: string
    device?: Device
    downloadUrl?: string
    id?: string | number
    versionId?: string | number
    name?: string
    platform?: string
    remark?: string
    status?: Status
    updateContent?: string
    updatedUser?: string
    updateTime?: string
    versionNumber?: string
    pushMode?: PushMode
    pushStatus?: PushStatus
    pushTime?: string
  }

  type PushVersionParams = {
    item: VersionItem
    pushMode: PushMode
    pushTime?: string
  }

  // 版本-区域列表
  type VersionRegionItem = {
    ancestors?: string
    children?: VersionRegionItem[]
    cityCode?: string
    cityName?: string
    code?: string
    districtCode?: string
    districtName?: string
    hasChildren?: boolean
    id?: string | number
    name?: string
    parentCode?: string
    parentId?: string | number
    parentName?: string
    provinceCode?: string
    provinceName?: string
    regionLevel?: number
    remark?: string
    sort?: number
    townCode?: string
    townName?: string
    villageCode?: string
    villageName?: string
  }
}
