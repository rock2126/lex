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

  if (!config.sourceCode?.trim()) errors.push('请选择 MT5 行情源')
  if (config.dataType !== 'M1' || config.onlyQuoteSession) errors.push('仅支持已收盘的 M1，不支持历史逐笔或时段过滤')
  if (!config.symbols?.length || config.symbols.length > 50 || config.symbols.some((row) => !row.sourcePattern || !row.targetTransform)) {
    errors.push('请选择 1 至 50 个已配置映射的品种')
  }
  const from = Date.parse(`${config.fromTime?.replace(' ', 'T')}Z`)
  const to = Date.parse(`${config.toTime?.replace(' ', 'T')}Z`)
  if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || to > Date.now() || to - from > 7 * 86400000) {
    errors.push('请选择已收盘的 UTC 时间范围，最长 7 天')
  }
  if (config.mode !== 'REPLACE') {
    errors.push('历史 K 线同步仅支持替换模式')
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

const SYNC_LOG_LABELS = new Map([
  ['START', '任务启动'],
  ['SYMBOL_START', '开始同步品种'],
  ['SOURCE_READY', '行情源已响应'],
  ['M1', '分段写入完成'],
  ['SYMBOL_DONE', '品种同步完成'],
  ['SYMBOL', '品种同步失败'],
  ['END', '任务结束'],
  ['STOP', '任务已停止']
])

export function syncLogLabel(tag: string): string {
  return SYNC_LOG_LABELS.get(tag) ?? tag
}

export function isAnomalySyncLog(entry: QuoteSyncLogEntry): boolean {
  return entry.isAnomaly === true || entry.level === 'ERROR' || entry.level === 'WARN'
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
