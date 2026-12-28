export type VersionDevice = 'ios' | 'android'
export type VersionUpdateType = 'mandatory_update' | 'update_prompt' | 'no_update_prompt'
export type VersionPushMode = 'immediate' | 'scheduled'
export type VersionPushStatus = 'pending' | 'pushed' | 'deleted'
export type VersionAnalyticsRange = '24h' | '7d' | '30d' | 'all'

export type VersionPolicyRecord = {
  id: string
  versionId: number
  versionNumber: string
  device: VersionDevice
  status: VersionUpdateType
  pushStatus: VersionPushStatus
  updateContent?: string
}

export type VersionCoverageInput = {
  version: string
  deviceCount: number
}

export type VersionCoverageSlice = {
  name: string
  value: number
  percentage: number
}

export type VersionUpdateEventInput = {
  timestampMs: number
  count: number
  isCrossVersion?: boolean
}

export type VersionProgressSeries = {
  range: VersionAnalyticsRange
  granularity: 'hour' | 'day'
  labels: string[]
  counts: number[]
  cumulativeCounts: number[]
  totalUpdatedInRange: number
}

export type VersionRatesSummary = {
  updateRatePct: number
  crossVersionRatePct: number
}

export type ClientUpdatePolicyResult = {
  needsUpdate: boolean
  forceUpdate: boolean
  targetVersion: VersionPolicyRecord | null
  blockingForceVersionIds: number[]
}

export type ScheduledPushValidationResult = {
  valid: boolean
  message?: string
}

export type EditableVersionField =
  | 'versionId'
  | 'device'
  | 'pushTime'
  | 'versionNumber'
  | 'downloadUrl'
  | 'updateContent'
  | 'status'
  | 'name'

/**
 * Aggregate device coverage by version:
 * - Sums duplicate version labels
 * - Sorts descending by device count
 * - Keeps top `maxTop` (default 9 per prototype spec) versions and merges the rest into `Other`
 */
export function aggregateVersionCoverage(
  entries: readonly VersionCoverageInput[],
  maxTop = 9,
  otherLabel = 'Other'
): VersionCoverageSlice[] {
  const countsMap = new Map<string, number>()
  for (const entry of entries) {
    const label = String(entry.version || '').trim()
    const count = Number(entry.deviceCount)
    if (!label || !Number.isFinite(count) || count <= 0) continue
    countsMap.set(label, (countsMap.get(label) || 0) + count)
  }

  const sorted = Array.from(countsMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))

  const total = sorted.reduce((sum, item) => sum + item.value, 0)
  if (total <= 0) return []

  const topItems = sorted.slice(0, Math.max(1, maxTop))
  const overflow = sorted.slice(Math.max(1, maxTop))
  const otherTotal = overflow.reduce((sum, item) => sum + item.value, 0)

  const combined = otherTotal > 0 ? [...topItems, { name: otherLabel, value: otherTotal }] : topItems
  return combined.map((item) => ({
    name: item.name,
    value: item.value,
    percentage: Number(((item.value / total) * 100).toFixed(2))
  }))
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatHourBucket(ms: number): string {
  const d = new Date(ms)
  return `${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:00`
}

function formatDayBucket(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

/**
 * Build update progress area chart buckets per prototype spec:
 * - '24h': 1-hour granularity (24 buckets ending at nowMs)
 * - '7d': 1-day granularity (7 buckets ending at nowMs)
 * - '30d': 1-day granularity (30 buckets ending at nowMs)
 * - 'all': 1-day granularity from earliest event day to nowMs (minimum 7 days if empty)
 */
export function buildUpdateProgressSeries(
  events: readonly VersionUpdateEventInput[],
  range: VersionAnalyticsRange,
  nowMs: number = Date.now()
): VersionProgressSeries {
  const HOUR_MS = 3600 * 1000
  const DAY_MS = 86400 * 1000

  if (range === '24h') {
    const endHour = Math.floor(nowMs / HOUR_MS) * HOUR_MS
    const startHour = endHour - 23 * HOUR_MS
    const buckets = new Map<string, number>()
    const labels: string[] = []
    for (let i = 0; i < 24; i += 1) {
      const label = formatHourBucket(startHour + i * HOUR_MS)
      labels.push(label)
      buckets.set(label, 0)
    }
    for (const ev of events) {
      if (ev.timestampMs < startHour || ev.timestampMs > endHour + HOUR_MS - 1) continue
      const label = formatHourBucket(Math.floor(ev.timestampMs / HOUR_MS) * HOUR_MS)
      if (buckets.has(label)) {
        buckets.set(label, (buckets.get(label) || 0) + Math.max(0, ev.count))
      }
    }
    const counts = labels.map((l) => buckets.get(l) || 0)
    let running = 0
    const cumulativeCounts = counts.map((c) => {
      running += c
      return running
    })
    return {
      range,
      granularity: 'hour',
      labels,
      counts,
      cumulativeCounts,
      totalUpdatedInRange: running
    }
  }

  const endDay = Math.floor(nowMs / DAY_MS) * DAY_MS
  let dayCount = range === '7d' ? 7 : range === '30d' ? 30 : 7
  if (range === 'all' && events.length > 0) {
    const minTs = Math.min(...events.map((e) => e.timestampMs))
    const startFromMin = Math.floor(minTs / DAY_MS) * DAY_MS
    dayCount = Math.max(1, Math.min(365, Math.floor((endDay - startFromMin) / DAY_MS) + 1))
  }
  const startDay = endDay - (dayCount - 1) * DAY_MS
  const buckets = new Map<string, number>()
  const labels: string[] = []
  for (let i = 0; i < dayCount; i += 1) {
    const label = formatDayBucket(startDay + i * DAY_MS)
    labels.push(label)
    buckets.set(label, 0)
  }
  for (const ev of events) {
    if (ev.timestampMs < startDay || ev.timestampMs > endDay + DAY_MS - 1) continue
    const label = formatDayBucket(Math.floor(ev.timestampMs / DAY_MS) * DAY_MS)
    if (buckets.has(label)) {
      buckets.set(label, (buckets.get(label) || 0) + Math.max(0, ev.count))
    }
  }
  const counts = labels.map((l) => buckets.get(l) || 0)
  let running = 0
  const cumulativeCounts = counts.map((c) => {
    running += c
    return running
  })
  return {
    range,
    granularity: 'day',
    labels,
    counts,
    cumulativeCounts,
    totalUpdatedInRange: running
  }
}

export function computeVersionRates(totalDevices: number, updatedDevices: number, crossVersionUpdatedDevices: number): VersionRatesSummary {
  const safeTotal = Math.max(0, totalDevices)
  const safeUpdated = Math.max(0, updatedDevices)
  const safeCross = Math.max(0, Math.min(safeUpdated, crossVersionUpdatedDevices))
  return {
    updateRatePct: safeTotal > 0 ? Number(((safeUpdated / safeTotal) * 100).toFixed(2)) : 0,
    crossVersionRatePct: safeUpdated > 0 ? Number(((safeCross / safeUpdated) * 100).toFixed(2)) : 0
  }
}

/**
 * Prototype version update evaluation logic (`版本更新（wjh）.html`):
 * - Only active (non-deleted, pushed) versions of the same device participate.
 * - If currentVersionId >= maxVersionId -> no update needed.
 * - If any active version in (currentVersionId, maxVersionId] is `mandatory_update` -> forceUpdate = true,
 *   while displaying the latest (maxVersionId) version's details.
 * - Deleted versions are excluded and no longer trigger force update.
 */
export function evaluateClientUpdatePolicy(
  currentVersionId: number,
  device: VersionDevice,
  versions: readonly VersionPolicyRecord[]
): ClientUpdatePolicyResult {
  const active = versions.filter((v) => v.device === device && v.pushStatus === 'pushed').sort((a, b) => a.versionId - b.versionId)

  if (active.length === 0) {
    return { needsUpdate: false, forceUpdate: false, targetVersion: null, blockingForceVersionIds: [] }
  }

  const latest = active[active.length - 1]
  if (currentVersionId >= latest.versionId) {
    return { needsUpdate: false, forceUpdate: false, targetVersion: null, blockingForceVersionIds: [] }
  }

  const intermediate = active.filter((v) => v.versionId > currentVersionId && v.versionId <= latest.versionId)
  const blockingForceVersionIds = intermediate.filter((v) => v.status === 'mandatory_update').map((v) => v.versionId)

  return {
    needsUpdate: true,
    forceUpdate: blockingForceVersionIds.length > 0,
    targetVersion: latest,
    blockingForceVersionIds
  }
}

export function validateScheduledPushTime(
  pushMode: VersionPushMode,
  scheduledTimeStr?: string,
  nowMs: number = Date.now()
): ScheduledPushValidationResult {
  if (pushMode === 'immediate') {
    return { valid: true }
  }
  const raw = String(scheduledTimeStr || '').trim()
  if (!raw) {
    return { valid: false, message: '请选择定时推送时间' }
  }
  const parsedMs = Date.parse(raw.replace(' ', 'T'))
  if (Number.isNaN(parsedMs)) {
    return { valid: false, message: '定时推送时间格式无效' }
  }
  if (parsedMs <= nowMs) {
    return { valid: false, message: '更新时间只能选择未来的时间' }
  }
  return { valid: true }
}

/**
 * Field editability per pushStatus (`版本更新（wjh）.html` §1.4):
 * - pending: all fields editable
 * - pushed: versionId / device / pushTime locked; versionNumber / downloadUrl / updateContent editable
 * - deleted: all fields read-only
 */
export function isVersionFieldEditable(pushStatus: VersionPushStatus | undefined, field: EditableVersionField): boolean {
  if (!pushStatus || pushStatus === 'pending') return true
  if (pushStatus === 'deleted') return false
  // pushed: lock versionId, device, pushTime
  return field !== 'versionId' && field !== 'device' && field !== 'pushTime'
}
