import type { QuoteSyncHistoryItem, QuoteSyncLogEntry, QuoteSyncStatus, QuoteSyncTaskConfig } from '@/services/api/market/syncHistory'

export const MAX_CONCURRENT_SYNC_TASKS = 1

export const SYNC_STATUS_META: Record<
  QuoteSyncStatus,
  { label: string; color: 'default' | 'processing' | 'success' | 'warning' | 'error'; canStop: boolean }
> = {
  WAITING: { label: '等待中', color: 'default', canStop: true },
  SYNCING: { label: '同步中', color: 'processing', canStop: true },
  SUCCESS: { label: '同步成功', color: 'success', canStop: false },
  PARTIAL_SUCCESS: { label: '部分成功', color: 'warning', canStop: false },
  FAILED: { label: '同步失败', color: 'error', canStop: false }
}

export interface SyncTaskValidationResult {
  valid: boolean
  errors: string[]
}

export function validateSyncTaskConfig(
  config: QuoteSyncTaskConfig,
  activeTasksCount = 0,
  maxConcurrent: number = MAX_CONCURRENT_SYNC_TASKS
): SyncTaskValidationResult {
  const errors: string[] = []

  if (activeTasksCount >= maxConcurrent) {
    errors.push(`当前已有 ${activeTasksCount} 条同步任务正在运行，一次仅可运行 ${maxConcurrent} 条同步任务`)
  }

  const server = (config.server || '').trim()
  if (!server) {
    errors.push('服务器地址为必填项（格式如 access.demo.ct4.com:443）')
  } else if (!/^[^:\s]+:\d{1,5}$/.test(server)) {
    errors.push('服务器地址须包含端口（格式：host:port）')
  } else {
    const port = Number(server.split(':').pop())
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.push('服务器端口必须在 1 ~ 65535 之间')
    }
  }

  if (!(config.account || '').trim()) {
    errors.push('账号为必填项')
  }
  if (!(config.password || '').trim()) {
    errors.push('密码为必填项')
  }

  if (config.fromTime && config.toTime && config.fromTime > config.toTime) {
    errors.push('开始时间不能晚于结束时间')
  }

  // Per V2.1.0 spec, both M1 and Ticks currently enforce REPLACE mode
  if (config.mode !== 'REPLACE' && config.mode !== 'MERGE') {
    errors.push('同步模式无效')
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

/**
 * Determines final task status when manually stopped per V2.1.0 spec:
 * - WAITING -> FAILED
 * - SYNCING with 0 completed symbols -> FAILED
 * - SYNCING with >=1 completed symbols -> PARTIAL_SUCCESS
 */
export function resolveStatusAfterStop(task: Pick<QuoteSyncHistoryItem, 'status' | 'successSymbols'>): QuoteSyncStatus {
  if (task.status === 'WAITING') return 'FAILED'
  if (task.status === 'SYNCING') {
    return task.successSymbols >= 1 ? 'PARTIAL_SUCCESS' : 'FAILED'
  }
  return task.status
}

export function normalizeSyncSymbols(rows: QuoteSyncTaskConfig['symbols']): QuoteSyncTaskConfig['symbols'] {
  const cleaned = rows
    .map((r) => ({
      sourcePattern: r.sourcePattern.trim(),
      targetTransform: r.targetTransform?.trim() || ''
    }))
    .filter((r) => r.sourcePattern.length > 0)
  if (cleaned.length === 0) {
    return [{ sourcePattern: '*', targetTransform: '' }]
  }
  return cleaned
}

export function isAnomalySyncLog(entry: QuoteSyncLogEntry): boolean {
  if (entry.isAnomaly) return true
  if (entry.level === 'ERROR' || entry.level === 'WARN') return true
  return /失败|部分成功|停止|中断/.test(`${entry.tag} ${entry.message}`)
}

export function findNextAnomalyIndex(logs: readonly QuoteSyncLogEntry[], currentIndex: number, direction: 'next' | 'prev'): number {
  const anomalyIndices: number[] = []
  logs.forEach((entry, idx) => {
    if (isAnomalySyncLog(entry)) anomalyIndices.push(idx)
  })
  if (anomalyIndices.length === 0) return -1

  if (direction === 'next') {
    const found = anomalyIndices.find((idx) => idx > currentIndex)
    return found !== undefined ? found : anomalyIndices[0]
  }
  for (let i = anomalyIndices.length - 1; i >= 0; i--) {
    if (anomalyIndices[i] < currentIndex) return anomalyIndices[i]
  }
  return anomalyIndices[anomalyIndices.length - 1]
}
