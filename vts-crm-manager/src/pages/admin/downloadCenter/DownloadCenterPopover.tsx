import { CloudDownloadOutlined, DownloadOutlined, RightOutlined } from '@ant-design/icons'
import { Badge, Button, Empty, List, message, Popover, Space, Spin, Tag, Typography } from 'antd'
import React, { useCallback, useEffect, useState } from 'react'

import { downloadExportFile, getRecentDownloadJobs } from '@/services/api/downloadCenter'

import {
  DOWNLOAD_STATUS_META,
  type DownloadJobRecord,
  evaluateDownloadRetention,
  filterRecentSevenDayJobs,
  getDownloadRowActions
} from './model'

const { Text } = Typography

export interface DownloadCenterPopoverProps {
  /** Current manager account ID used for client-side user-scope defense-in-depth */
  currentUserId?: string
  /** Controlled open state (supports auto-open when an export starts) */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Navigation callback to full `/admin/download-center` page */
  onOpenFullCenter?: () => void
  /** Increment to force refresh when a new export task is submitted */
  refreshSignal?: number
}

export const DownloadCenterPopover: React.FC<DownloadCenterPopoverProps> = ({
  currentUserId,
  open,
  onOpenChange,
  onOpenFullCenter,
  refreshSignal = 0
}) => {
  const [internalOpen, setInternalOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [jobs, setJobs] = useState<DownloadJobRecord[]>([])
  const [pendingBackend, setPendingBackend] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const effectiveOpen = open ?? internalOpen
  const setOpen = (next: boolean) => {
    if (open === undefined) {
      setInternalOpen(next)
    }
    onOpenChange?.(next)
  }

  const fetchRecent = useCallback(async () => {
    setLoading(true)
    const res = await getRecentDownloadJobs(7)
    if (res.pendingBackend) {
      setPendingBackend(true)
      setJobs([])
    } else if (res.success && Array.isArray(res.data)) {
      setPendingBackend(false)
      const scoped = currentUserId ? filterRecentSevenDayJobs(res.data, currentUserId) : res.data
      setJobs(scoped)
    } else {
      setPendingBackend(false)
    }
    setLoading(false)
  }, [currentUserId])

  useEffect(() => {
    if (effectiveOpen || refreshSignal > 0) {
      fetchRecent()
    }
  }, [effectiveOpen, refreshSignal, fetchRecent])

  const activeCount = jobs.filter((item) => item.status === 'PENDING' || item.status === 'PROCESSING').length

  const handleDownload = async (job: DownloadJobRecord) => {
    setDownloadingId(job.id)
    const res = await downloadExportFile(job.id, job.fileName)
    setDownloadingId(null)
    if (!res.success) {
      message.error(res.message || '下载导出文件失败')
      return
    }
    message.success(`开始下载 ${job.fileName}`)
  }

  const content = (
    <div style={{ width: 380 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text strong>近 7 天导出任务</Text>
        {onOpenFullCenter ? (
          <Button
            type="link"
            size="small"
            onClick={() => {
              setOpen(false)
              onOpenFullCenter()
            }}
          >
            前往下载中心 <RightOutlined />
          </Button>
        ) : null}
      </div>

      {loading ? (
        <div style={{ padding: '24px 0', textAlign: 'center' }}>
          <Spin size="small" />
        </div>
      ) : pendingBackend ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="下载中心接口待部署（HTTP 404）" />
      ) : jobs.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="近 7 天暂无您的导出记录" />
      ) : (
        <List<DownloadJobRecord>
          size="small"
          dataSource={jobs.slice(0, 8)}
          renderItem={(job) => {
            const statusMeta = DOWNLOAD_STATUS_META[job.status]
            const retention = evaluateDownloadRetention(job.createdAt)
            const flags = getDownloadRowActions(job)
            return (
              <List.Item
                actions={
                  flags.canDownload
                    ? [
                        <Button
                          key="dl"
                          type="link"
                          size="small"
                          icon={<DownloadOutlined />}
                          loading={downloadingId === job.id}
                          onClick={() => handleDownload(job)}
                        >
                          下载
                        </Button>
                      ]
                    : undefined
                }
              >
                <List.Item.Meta
                  title={
                    <Space size={6}>
                      <Text ellipsis style={{ maxWidth: 200 }}>
                        {job.fileName}
                      </Text>
                      <Tag color={statusMeta.color}>{statusMeta.label}</Tag>
                    </Space>
                  }
                  description={
                    <Space size={8} style={{ fontSize: 12 }}>
                      <Text type="secondary">{job.moduleName}</Text>
                      <Text type="secondary">{job.rowCount} 条</Text>
                      <Text type={retention.expired ? 'danger' : 'secondary'}>{retention.label}</Text>
                    </Space>
                  }
                />
              </List.Item>
            )
          }}
        />
      )}
    </div>
  )

  return (
    <Popover content={content} trigger="click" placement="bottomRight" open={effectiveOpen} onOpenChange={setOpen}>
      <Badge count={activeCount} size="small" offset={[-2, 4]}>
        <Button type="text" icon={<CloudDownloadOutlined style={{ fontSize: 18 }} />} aria-label="下载中心" />
      </Badge>
    </Popover>
  )
}

export default DownloadCenterPopover
