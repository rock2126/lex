export type DownloadJobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

export interface DownloadJobRecord {
  id: string
  fileName: string
  /** Numeric row count stored as string per VTS rules */
  rowCount: string
  moduleCode: string
  moduleName: string
  applicantId: string
  applicantName: string
  createdAt: string
  completedAt?: string
  expiresAt?: string
  status: DownloadJobStatus
  failureReason?: string
  deleted?: boolean
}

export const DOWNLOAD_MAX_EXPORT_ROWS = 50000
export const DOWNLOAD_RETENTION_DAYS = 7
export const DOWNLOAD_MAX_ROW_EXCEEDED_MESSAGE = '导出的数据超过50000条，请重新筛选后再次导出。'

export const DOWNLOAD_STATUS_META: Readonly<Record<DownloadJobStatus, { label: string; color: string }>> = {
  PENDING: { label: '待处理', color: 'default' },
  PROCESSING: { label: '处理中', color: 'processing' },
  COMPLETED: { label: '已完成', color: 'success' },
  FAILED: { label: '导出失败', color: 'error' }
}

/**
 * Modules eligible for Download Center async export.
 * Explicitly excludes swap & symbol-list import/export per prototype spec.
 */
export const EXPORT_MODULE_OPTIONS: ReadonlyArray<{ code: string; englishName: string; label: string }> = [
  { code: 'ACCOUNT_LIST', englishName: 'AccountList', label: '账户列表' },
  { code: 'ORDER_LIST', englishName: 'OrderList', label: '订单列表' },
  { code: 'POSITION_LIST', englishName: 'PositionList', label: '持仓列表' },
  { code: 'DEAL_LIST', englishName: 'DealList', label: '成交列表' },
  { code: 'FUNDING_LIST', englishName: 'FundingList', label: '出入金列表' },
  { code: 'CUSTOMER_LIST', englishName: 'CustomerList', label: '客户列表' },
  { code: 'AUDIT_LOG', englishName: 'AuditLog', label: '操作日志' }
]

export interface ExportLimitValidation {
  valid: boolean
  rowCount: number
  maxRows: number
  message?: string
}

export function validateExportRowLimit(rowCountInput: string | number): ExportLimitValidation {
  const parsed = typeof rowCountInput === 'number' ? rowCountInput : Number(String(rowCountInput).trim())
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) {
    return {
      valid: false,
      rowCount: 0,
      maxRows: DOWNLOAD_MAX_EXPORT_ROWS,
      message: '导出条数无效'
    }
  }
  if (parsed === 0) {
    return {
      valid: false,
      rowCount: 0,
      maxRows: DOWNLOAD_MAX_EXPORT_ROWS,
      message: '当前筛选条件下没有可导出的数据'
    }
  }
  if (parsed > DOWNLOAD_MAX_EXPORT_ROWS) {
    return {
      valid: false,
      rowCount: parsed,
      maxRows: DOWNLOAD_MAX_EXPORT_ROWS,
      message: DOWNLOAD_MAX_ROW_EXCEEDED_MESSAGE
    }
  }
  return {
    valid: true,
    rowCount: parsed,
    maxRows: DOWNLOAD_MAX_EXPORT_ROWS
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

/**
 * Formats filename strictly as `<ModuleEnglishName>_<MMDDHHmmss>.xlsx`.
 * Uses UTC components when `useUtc` is true, or local time by default.
 */
export function formatDownloadFileName(moduleEnglishName: string, date: Date = new Date(), useUtc = false): string {
  const sanitizedModule = moduleEnglishName.replace(/[^A-Za-z0-9_-]/g, '') || 'Export'
  const month = useUtc ? date.getUTCMonth() + 1 : date.getMonth() + 1
  const day = useUtc ? date.getUTCDate() : date.getDate()
  const hours = useUtc ? date.getUTCHours() : date.getHours()
  const minutes = useUtc ? date.getUTCMinutes() : date.getMinutes()
  const seconds = useUtc ? date.getUTCSeconds() : date.getSeconds()
  const stamp = `${pad2(month)}${pad2(day)}${pad2(hours)}${pad2(minutes)}${pad2(seconds)}`
  return `${sanitizedModule}_${stamp}.xlsx`
}

export interface RetentionStatus {
  expired: boolean
  remainingDays: number
  remainingHours: number
  expiresAtIso: string
  label: string
}

export function evaluateDownloadRetention(
  createdAt: string,
  now: Date = new Date(),
  retentionDays: number = DOWNLOAD_RETENTION_DAYS
): RetentionStatus {
  const createdMs = Date.parse(createdAt)
  if (Number.isNaN(createdMs)) {
    return {
      expired: false,
      remainingDays: retentionDays,
      remainingHours: retentionDays * 24,
      expiresAtIso: '',
      label: `${retentionDays} 天内有效`
    }
  }
  const expiresMs = createdMs + retentionDays * 24 * 60 * 60 * 1000
  const diffMs = expiresMs - now.getTime()
  const expiresAtIso = new Date(expiresMs).toISOString()

  if (diffMs <= 0) {
    return {
      expired: true,
      remainingDays: 0,
      remainingHours: 0,
      expiresAtIso,
      label: '已过期（超过 7 天）'
    }
  }

  const remainingHours = Math.ceil(diffMs / (60 * 60 * 1000))
  const remainingDays = Math.floor(diffMs / (24 * 60 * 60 * 1000))
  const label = remainingDays >= 1 ? `剩余 ${remainingDays} 天` : `剩余 ${remainingHours} 小时`
  return {
    expired: false,
    remainingDays,
    remainingHours,
    expiresAtIso,
    label
  }
}

export interface DownloadRowActionFlags {
  canDownload: boolean
  canRetry: boolean
  canDelete: boolean
}

export function getDownloadRowActions(job: DownloadJobRecord, now: Date = new Date()): DownloadRowActionFlags {
  if (job.status === 'PENDING' || job.status === 'PROCESSING') {
    return { canDownload: false, canRetry: false, canDelete: false }
  }
  if (job.status === 'FAILED') {
    return { canDownload: false, canRetry: true, canDelete: true }
  }
  const retention = evaluateDownloadRetention(job.createdAt, now)
  return {
    canDownload: !retention.expired,
    canRetry: false,
    canDelete: true
  }
}

/**
 * Enforces user-scoped isolation on the client side as defense-in-depth:
 * each manager sees only their own export files.
 */
export function filterJobsForCurrentUser(jobs: readonly DownloadJobRecord[], currentUserId: string | undefined): DownloadJobRecord[] {
  if (!currentUserId) return []
  return jobs.filter((job) => !job.deleted && String(job.applicantId) === String(currentUserId))
}

export function filterRecentSevenDayJobs(
  jobs: readonly DownloadJobRecord[],
  currentUserId: string | undefined,
  now: Date = new Date()
): DownloadJobRecord[] {
  return filterJobsForCurrentUser(jobs, currentUserId)
    .filter((job) => !evaluateDownloadRetention(job.createdAt, now).expired)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}
