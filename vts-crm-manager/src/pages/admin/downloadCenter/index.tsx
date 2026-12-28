import { CloudDownloadOutlined, DeleteOutlined, DownloadOutlined, ExportOutlined, ReloadOutlined } from '@ant-design/icons'
import { useModel } from '@umijs/max'
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { Dayjs } from 'dayjs'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  createDownloadExportJob,
  deleteDownloadJob,
  downloadExportFile,
  getDownloadJobList,
  retryDownloadJob
} from '@/services/api/downloadCenter'

import {
  DOWNLOAD_MAX_EXPORT_ROWS,
  DOWNLOAD_RETENTION_DAYS,
  DOWNLOAD_STATUS_META,
  type DownloadJobRecord,
  type DownloadJobStatus,
  evaluateDownloadRetention,
  EXPORT_MODULE_OPTIONS,
  filterJobsForCurrentUser,
  formatDownloadFileName,
  getDownloadRowActions,
  validateExportRowLimit
} from './model'

const { Text } = Typography
const { RangePicker } = DatePicker

interface ExportCreateFormValues {
  moduleCode: string
  rowCount: number
}

export default function DownloadCenterPage() {
  const { initialState } = useModel('@@initialState')
  const currentUser = initialState?.currentUser as { user_id?: string; id?: string; user_name?: string; account?: string } | undefined
  const currentUserId = String(currentUser?.user_id || currentUser?.id || '')
  const currentUserName = currentUser?.user_name || currentUser?.account || '当前账号'

  const [loading, setLoading] = useState(false)
  const [jobs, setJobs] = useState<DownloadJobRecord[]>([])
  const [total, setTotal] = useState(0)
  const [pendingBackend, setPendingBackend] = useState(false)
  const [backendError, setBackendError] = useState<string | undefined>(undefined)

  const [fileNameFilter, setFileNameFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<DownloadJobStatus | undefined>(undefined)
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [busyId, setBusyId] = useState<string | null>(null)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createForm] = Form.useForm<ExportCreateFormValues>()
  const prevStatusMapRef = useRef<Map<string, DownloadJobStatus>>(new Map())

  const loadJobs = useCallback(async () => {
    setLoading(true)
    const res = await getDownloadJobList({
      current: page,
      size: pageSize,
      fileName: fileNameFilter.trim() || undefined,
      applicantId: currentUserId || undefined,
      status: statusFilter,
      startTime: dateRange?.[0]?.startOf('day').format('YYYY-MM-DD HH:mm:ss'),
      endTime: dateRange?.[1]?.endOf('day').format('YYYY-MM-DD HH:mm:ss')
    })

    if (res.pendingBackend) {
      setPendingBackend(true)
      setBackendError(res.message)
      setJobs([])
      setTotal(0)
    } else if (res.success && res.data) {
      setPendingBackend(false)
      setBackendError(undefined)
      const rawRecords = Array.isArray(res.data.records) ? res.data.records : []
      const scoped = currentUserId ? filterJobsForCurrentUser(rawRecords, currentUserId) : rawRecords
      // Notify once when an in-flight job transitions to COMPLETED
      scoped.forEach((job) => {
        const previous = prevStatusMapRef.current.get(job.id)
        if ((previous === 'PENDING' || previous === 'PROCESSING') && job.status === 'COMPLETED') {
          message.success('导出完成')
        }
        prevStatusMapRef.current.set(job.id, job.status)
      })
      setJobs(scoped)
      setTotal(Number(res.data.total ?? scoped.length))
    } else {
      setPendingBackend(false)
      setBackendError(res.message || '加载下载中心任务失败')
    }
    setLoading(false)
  }, [page, pageSize, fileNameFilter, currentUserId, statusFilter, dateRange])

  useEffect(() => {
    loadJobs()
  }, [loadJobs])

  const handleDownload = async (record: DownloadJobRecord) => {
    setBusyId(record.id)
    const res = await downloadExportFile(record.id, record.fileName)
    setBusyId(null)
    if (!res.success) {
      message.error(res.message || '文件下载失败')
      return
    }
    message.success(`已开始下载 ${record.fileName}`)
  }

  const handleRetry = async (record: DownloadJobRecord) => {
    setBusyId(record.id)
    const res = await retryDownloadJob(record.id)
    setBusyId(null)
    if (!res.success) {
      message.error(res.message || '重试导出任务失败')
      return
    }
    message.success('已重新提交导出任务')
    await loadJobs()
  }

  const handleDelete = async (record: DownloadJobRecord) => {
    setBusyId(record.id)
    const res = await deleteDownloadJob(record.id)
    setBusyId(null)
    if (!res.success) {
      message.error(res.message || '删除导出记录失败')
      return
    }
    message.success('已软删除该导出记录（服务端文件保留归档）')
    await loadJobs()
  }

  const handleSubmitExportTask = async () => {
    const values = await createForm.validateFields()
    const limitCheck = validateExportRowLimit(values.rowCount)
    if (!limitCheck.valid) {
      message.error(limitCheck.message || '导出条数校验未通过')
      return
    }
    const moduleOption = EXPORT_MODULE_OPTIONS.find((item) => item.code === values.moduleCode)
    if (!moduleOption) {
      message.error('请选择有效的导出模块')
      return
    }
    setCreating(true)
    const res = await createDownloadExportJob({
      moduleCode: moduleOption.code,
      moduleEnglishName: moduleOption.englishName,
      rowCount: String(values.rowCount)
    })
    setCreating(false)
    if (!res.success) {
      message.error(res.message || '创建导出任务失败')
      return
    }
    message.success('异步导出任务已创建，请稍候查看进度')
    setCreateModalOpen(false)
    createForm.resetFields()
    await loadJobs()
  }

  const columns = useMemo<ColumnsType<DownloadJobRecord>>(
    () => [
      {
        title: '文件名称',
        dataIndex: 'fileName',
        key: 'fileName',
        width: 260,
        ellipsis: true,
        render: (val: string) => <Text code>{val}</Text>
      },
      {
        title: '数据条数',
        dataIndex: 'rowCount',
        key: 'rowCount',
        width: 110,
        align: 'right'
      },
      {
        title: '操作模块',
        dataIndex: 'moduleName',
        key: 'moduleName',
        width: 130
      },
      {
        title: '申请人',
        dataIndex: 'applicantName',
        key: 'applicantName',
        width: 130
      },
      {
        title: '申请时间',
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 180,
        defaultSortOrder: 'descend',
        sorter: (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
      },
      {
        title: '保留期限（7 天）',
        key: 'retention',
        width: 150,
        render: (_: unknown, record) => {
          const retention = evaluateDownloadRetention(record.createdAt)
          return <Tag color={retention.expired ? 'default' : 'blue'}>{retention.label}</Tag>
        }
      },
      {
        title: '进度',
        dataIndex: 'status',
        key: 'status',
        width: 120,
        render: (status: DownloadJobStatus, record) => {
          const meta = DOWNLOAD_STATUS_META[status]
          const tag = <Tag color={meta?.color || 'default'}>{meta?.label || status}</Tag>
          if (status === 'FAILED' && record.failureReason) {
            return <Tooltip title={record.failureReason}>{tag}</Tooltip>
          }
          return tag
        }
      },
      {
        title: '操作',
        key: 'actions',
        fixed: 'right',
        width: 180,
        render: (_: unknown, record) => {
          const flags = getDownloadRowActions(record)
          const isBusy = busyId === record.id
          if (!flags.canDownload && !flags.canRetry && !flags.canDelete) {
            return <Text type="secondary">处理中，不可操作</Text>
          }
          return (
            <Space size={6}>
              {flags.canDownload ? (
                <Button type="link" size="small" icon={<DownloadOutlined />} loading={isBusy} onClick={() => handleDownload(record)}>
                  下载
                </Button>
              ) : null}
              {flags.canRetry ? (
                <Button type="link" size="small" icon={<ReloadOutlined />} loading={isBusy} onClick={() => handleRetry(record)}>
                  重试
                </Button>
              ) : null}
              {flags.canDelete ? (
                <Popconfirm
                  title="确认删除该导出记录？"
                  description="仅软删除前端记录，不会影响服务器已归档文件。"
                  okText="删除"
                  cancelText="取消"
                  disabled={isBusy}
                  onConfirm={() => handleDelete(record)}
                >
                  <Button type="link" size="small" danger icon={<DeleteOutlined />} loading={isBusy}>
                    删除
                  </Button>
                </Popconfirm>
              ) : null}
            </Space>
          )
        }
      }
    ],
    [busyId]
  )

  const watchedModuleCode = Form.useWatch('moduleCode', createForm)
  const previewFileName = useMemo(() => {
    const matched = EXPORT_MODULE_OPTIONS.find((item) => item.code === watchedModuleCode)
    return formatDownloadFileName(matched?.englishName || 'AccountList')
  }, [watchedModuleCode])

  return (
    <PageContainer pageBgColorMode="gray">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {pendingBackend ? (
          <Alert
            type="warning"
            showIcon
            message="下载中心后端接口待接入（Wave-3 `/api/blade-resource/download-center/*` 返回 404）"
            description={`已实现本人数据隔离、单次最多 ${DOWNLOAD_MAX_EXPORT_ROWS.toLocaleString()} 条导出限制校验、<Module>_<MMDDHHmmss>.xlsx 命名规则、${DOWNLOAD_RETENTION_DAYS} 天有效期状态提示及任务状态操作约束；写操作保持失败关闭。`}
          />
        ) : backendError ? (
          <Alert type="error" showIcon message={backendError} />
        ) : null}

        <Card
          title={
            <Space>
              <CloudDownloadOutlined />
              <span>下载中心</span>
              <Tag color="blue">仅显示本人导出文件 · 保留 {DOWNLOAD_RETENTION_DAYS} 天</Tag>
            </Space>
          }
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} loading={loading} onClick={loadJobs}>
                刷新
              </Button>
              <Button
                type="primary"
                icon={<ExportOutlined />}
                onClick={() => {
                  createForm.setFieldsValue({ moduleCode: 'ACCOUNT_LIST', rowCount: 1000 })
                  setCreateModalOpen(true)
                }}
              >
                新建异步导出
              </Button>
            </Space>
          }
        >
          <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={8} md={6}>
              <Input.Search
                allowClear
                placeholder="搜索文件名称"
                value={fileNameFilter}
                onChange={(e) => setFileNameFilter(e.target.value)}
                onSearch={() => {
                  setPage(1)
                  loadJobs()
                }}
              />
            </Col>
            <Col xs={24} sm={8} md={4}>
              <Input value={currentUserName} disabled addonBefore="申请人" />
            </Col>
            <Col xs={24} sm={8} md={4}>
              <Select<DownloadJobStatus>
                allowClear
                style={{ width: '100%' }}
                placeholder="导出进度"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val)
                  setPage(1)
                }}
                options={[
                  { value: 'PENDING', label: DOWNLOAD_STATUS_META.PENDING.label },
                  { value: 'PROCESSING', label: DOWNLOAD_STATUS_META.PROCESSING.label },
                  { value: 'COMPLETED', label: DOWNLOAD_STATUS_META.COMPLETED.label },
                  { value: 'FAILED', label: DOWNLOAD_STATUS_META.FAILED.label }
                ]}
              />
            </Col>
            <Col xs={24} sm={16} md={8}>
              <RangePicker
                style={{ width: '100%' }}
                value={dateRange}
                onChange={(val) => {
                  setDateRange(val)
                  setPage(1)
                }}
              />
            </Col>
          </Row>

          <Table<DownloadJobRecord>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={jobs}
            scroll={{ x: 1180 }}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: true,
              showTotal: (t) => `共 ${t} 条导出记录`,
              onChange: (nextPage, nextSize) => {
                setPage(nextPage)
                setPageSize(nextSize)
              }
            }}
          />
        </Card>
      </Space>

      <Modal
        open={createModalOpen}
        title="新建异步导出任务"
        okText="提交导出"
        cancelText="取消"
        confirmLoading={creating}
        onCancel={() => setCreateModalOpen(false)}
        onOk={handleSubmitExportTask}
        destroyOnClose
      >
        <Form form={createForm} layout="vertical">
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message={`单次导出上限 ${DOWNLOAD_MAX_EXPORT_ROWS.toLocaleString()} 条（不含隔夜利息与品种列表导入导出）`}
          />
          <Form.Item label="导出模块" name="moduleCode" rules={[{ required: true, message: '请选择导出模块' }]}>
            <Select
              options={EXPORT_MODULE_OPTIONS.map((item) => ({
                value: item.code,
                label: `${item.label} (${item.englishName})`
              }))}
            />
          </Form.Item>
          <Form.Item
            label="当前筛选结果条数"
            name="rowCount"
            rules={[
              { required: true, message: '请输入待导出条数' },
              {
                validator: async (_, val: number) => {
                  const check = validateExportRowLimit(val)
                  if (!check.valid) throw new Error(check.message)
                }
              }
            ]}
            extra={
              <span>
                预览文件名：<Text code>{previewFileName}</Text>
              </span>
            }
          >
            <InputNumber style={{ width: '100%' }} min={1} max={1000000} precision={0} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  )
}
