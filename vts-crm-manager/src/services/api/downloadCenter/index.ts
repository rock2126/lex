import { request as umiRequest } from '@umijs/max'

import type { DownloadJobRecord, DownloadJobStatus } from '@/pages/admin/downloadCenter/model'
import { type Wave3ApiResult, wave3Get, wave3Mutate } from '@/services/api/security/http'

export interface DownloadJobListQuery {
  current?: number
  size?: number
  fileName?: string
  applicantId?: string
  status?: DownloadJobStatus
  startTime?: string
  endTime?: string
}

export interface DownloadJobListResult {
  records: DownloadJobRecord[]
  total: number
}

export interface CreateDownloadExportPayload {
  moduleCode: string
  moduleEnglishName: string
  rowCount: string
  filters?: Record<string, unknown>
  visibleColumns?: string[]
}

export async function getDownloadJobList(params?: DownloadJobListQuery) {
  return wave3Get<DownloadJobListResult>('/api/blade-resource/download-center/list', params as Record<string, unknown> | undefined)
}

export async function getRecentDownloadJobs(days = 7) {
  return wave3Get<DownloadJobRecord[]>('/api/blade-resource/download-center/recent', { days })
}

export async function createDownloadExportJob(payload: CreateDownloadExportPayload) {
  return wave3Mutate<DownloadJobRecord>('/api/blade-resource/download-center/create', 'POST', payload)
}

export async function retryDownloadJob(id: string) {
  return wave3Mutate<DownloadJobRecord>('/api/blade-resource/download-center/retry', 'POST', { id })
}

export async function deleteDownloadJob(id: string) {
  return wave3Mutate<boolean>('/api/blade-resource/download-center/remove', 'POST', { id })
}

export async function downloadExportFile(id: string, fallbackFileName: string): Promise<Wave3ApiResult<Blob>> {
  try {
    const response = await umiRequest<{ data: Blob; headers?: Record<string, string> }>('/api/blade-resource/download-center/download', {
      method: 'GET',
      params: { id },
      responseType: 'blob',
      getResponse: true,
      skipErrorHandler: true
    })
    const blob = response?.data
    if (!(blob instanceof Blob)) {
      return { success: false, message: '文件流异常，无法下载' }
    }
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const disposition = response?.headers?.['content-disposition'] || ''
      const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i)
      const downloadName = match?.[1] ? decodeURIComponent(match[1]) : fallbackFileName
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = downloadName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    }
    return { success: true, data: blob }
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } })?.response?.status
    const pendingBackend = status === 404 || status === 405 || status === 501
    return {
      success: false,
      status,
      pendingBackend,
      message: pendingBackend ? '下载中心后端接口尚未部署（HTTP 404）' : '导出文件下载失败，请稍后重试'
    }
  }
}
