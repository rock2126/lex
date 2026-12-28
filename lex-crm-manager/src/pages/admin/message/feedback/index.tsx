import { ReloadOutlined } from '@ant-design/icons'
import { useAccess, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Alert, Button, Card, Descriptions, Dropdown, Input, message, Modal, Select, Space, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { type HTMLAttributes, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { type FeedbackItem, type FeedbackStatus, getFeedbackList, replyFeedback, updateFeedbackStatus } from '@/services/api/crm/feedback'
import { push } from '@/utils/navigator'

const STATUS_META: Record<FeedbackStatus, { zh: string; en: string; color: string }> = {
  PENDING: { zh: '待处理', en: 'Pending', color: 'processing' },
  REPLIED: { zh: '已回复', en: 'Replied', color: 'success' },
  ARCHIVED: { zh: '已归档', en: 'Archived', color: 'default' }
}

export default function FeedbackPage() {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const access = useAccess()
  const canViewClient = access.canAdmin({ code: 'operations:customer:view' })

  const [page, setPage] = useState({ current: 1, size: 20 })
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<FeedbackStatus | undefined>()
  const [active, setActive] = useState<FeedbackItem | null>(null)
  const [replyText, setReplyText] = useState('')
  const [saving, setSaving] = useState(false)

  const { data, loading, refresh } = useRequest(
    () =>
      getFeedbackList({
        current: page.current,
        size: page.size,
        keyword: keyword.trim() || undefined,
        status
      }),
    { refreshDeps: [page, keyword, status] }
  )

  const records = data?.success ? data.data?.records || [] : []
  const backendPending = Boolean(data?.backendPending)

  const openDetail = (record: FeedbackItem) => {
    setActive(record)
    setReplyText(record.replyContent || '')
  }

  const handleReply = async () => {
    if (!active) return
    const content = replyText.trim()
    if (!content) {
      message.warning(isZh ? '请输入回复内容' : 'Reply content cannot be empty')
      return
    }
    setSaving(true)
    try {
      const res = await replyFeedback({ id: active.id, replyContent: content })
      if (!res?.success) {
        message.error(
          res?.backendPending
            ? isZh
              ? '意见反馈回复接口尚未部署（后端待联调）'
              : 'Feedback reply API is not yet available on the backend'
            : res?.message || (isZh ? '回复失败' : 'Failed to submit reply')
        )
        return
      }
      message.success(intl.formatMessage({ id: 'common.opSuccess' }))
      setActive(null)
      refresh()
    } finally {
      setSaving(false)
    }
  }

  const handleToggleArchive = async (record: FeedbackItem) => {
    const nextStatus: FeedbackStatus = record.status === 'ARCHIVED' ? 'PENDING' : 'ARCHIVED'
    setSaving(true)
    try {
      const res = await updateFeedbackStatus({ id: record.id, status: nextStatus })
      if (!res?.success) {
        message.error(
          res?.backendPending
            ? isZh
              ? '意见反馈状态接口尚未部署（后端待联调）'
              : 'Feedback status API is not yet available on the backend'
            : res?.message || (isZh ? '更新状态失败' : 'Failed to update status')
        )
        return
      }
      message.success(intl.formatMessage({ id: 'common.opSuccess' }))
      if (active?.id === record.id) setActive({ ...record, status: nextStatus })
      refresh()
    } finally {
      setSaving(false)
    }
  }

  const rowMenu = (record: FeedbackItem) => ({
    items: [
      { key: 'view', label: isZh ? '查看' : 'View', onClick: () => openDetail(record) },
      {
        key: 'archive',
        label: record.status === 'ARCHIVED' ? (isZh ? '取消归档' : 'Unarchive') : isZh ? '归档' : 'Archive',
        onClick: () => handleToggleArchive(record)
      },
      ...(canViewClient && record.clientId
        ? [
            {
              key: 'client',
              label: isZh ? '客户详情' : 'Client Details',
              onClick: () => push('/operations/customer/view/' + encodeURIComponent(record.clientId as string))
            }
          ]
        : [])
    ]
  })

  const columns: ColumnsType<FeedbackItem> = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 140,
      fixed: 'left'
    },
    {
      title: isZh ? '客户 ID' : 'Client ID',
      dataIndex: 'clientId',
      width: 140,
      render: (clientId?: string) => {
        if (!clientId) return '--'
        if (!canViewClient) return clientId
        return (
          <Typography.Link onClick={() => push('/operations/customer/view/' + encodeURIComponent(clientId))}>{clientId}</Typography.Link>
        )
      }
    },
    {
      title: isZh ? '客户名称' : 'Client Name',
      dataIndex: 'clientName',
      width: 140,
      render: (val?: string) => val || ''
    },
    {
      title: isZh ? '内容' : 'Content',
      dataIndex: 'content',
      width: 320,
      ellipsis: true,
      render: (text: string) => (
        <Tooltip title={text}>
          <span>{text || '--'}</span>
        </Tooltip>
      )
    },
    {
      title: isZh ? '联系方式' : 'Contact',
      dataIndex: 'contact',
      width: 180,
      render: (val?: string) => val || '--'
    },
    {
      title: isZh ? '状态' : 'Status',
      dataIndex: 'status',
      width: 110,
      render: (st?: FeedbackStatus) => {
        const key: FeedbackStatus = st || 'PENDING'
        const meta = STATUS_META[key]
        return <Tag color={meta.color}>{isZh ? meta.zh : meta.en}</Tag>
      }
    },
    {
      title: isZh ? '提交时间' : 'Submitted At',
      dataIndex: 'createTime',
      width: 170
    },
    {
      title: isZh ? '操作' : 'Action',
      key: 'actions',
      fixed: 'right',
      width: 140,
      render: (_, record) => (
        <Space size="small">
          <a onClick={() => openDetail(record)}>{isZh ? '查看' : 'View'}</a>
          <a onClick={() => handleToggleArchive(record)}>
            {record.status === 'ARCHIVED' ? (isZh ? '恢复' : 'Restore') : isZh ? '归档' : 'Archive'}
          </a>
        </Space>
      )
    }
  ]

  return (
    <PageContainer pageBgColorMode="gray" pageTitle={isZh ? '意见反馈' : 'Feedback'}>
      <Space direction="vertical" size="middle" className="w-full">
        <Card size="small">
          <Space wrap>
            <Input
              allowClear
              style={{ width: 240 }}
              placeholder={isZh ? '搜索客户 ID / 客户名称 / 反馈内容' : 'Search client ID / name / content'}
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value)
                setPage((prev) => ({ ...prev, current: 1 }))
              }}
            />
            <Select<FeedbackStatus>
              allowClear
              style={{ width: 150 }}
              placeholder={isZh ? '处理状态' : 'Status'}
              value={status}
              onChange={(val) => {
                setStatus(val)
                setPage((prev) => ({ ...prev, current: 1 }))
              }}
              options={(Object.keys(STATUS_META) as FeedbackStatus[]).map((key) => ({
                label: isZh ? STATUS_META[key].zh : STATUS_META[key].en,
                value: key
              }))}
            />
            <Button
              onClick={() => {
                setKeyword('')
                setStatus(undefined)
                setPage({ current: 1, size: 20 })
              }}
            >
              {isZh ? '重置' : 'Reset'}
            </Button>
            <Button icon={<ReloadOutlined />} onClick={refresh}>
              {isZh ? '刷新' : 'Refresh'}
            </Button>
          </Space>
        </Card>

        {!loading && backendPending && (
          <Alert
            type="warning"
            showIcon
            message={
              isZh
                ? '后端意见反馈服务（/api/trade-crm/crmApi/feedback/*）尚未上线，当前页面已就绪，接口发布后点击刷新即可加载数据。'
                : 'Backend feedback API (/api/trade-crm/crmApi/feedback/*) is pending deployment. Click Refresh once available.'
            }
            action={<Button onClick={refresh}>{isZh ? '重试' : 'Retry'}</Button>}
          />
        )}

        {!loading && data && !data.success && !backendPending && (
          <Alert
            type="error"
            message={data.message || (isZh ? '获取意见反馈列表失败' : 'Failed to load feedback')}
            action={<Button onClick={refresh}>{isZh ? '重试' : 'Retry'}</Button>}
          />
        )}

        <Card size="small">
          <Table<FeedbackItem>
            rowKey="id"
            size="small"
            loading={loading}
            dataSource={records}
            columns={columns}
            scroll={{ x: 'max-content' }}
            components={{
              body: {
                row: (props: HTMLAttributes<HTMLTableRowElement> & { 'data-row-key'?: string }) => {
                  const row = records.find((item) => item.id === props['data-row-key'])
                  const tr = <tr {...props} />
                  return row ? (
                    <Dropdown trigger={['contextMenu']} menu={rowMenu(row)}>
                      {tr}
                    </Dropdown>
                  ) : (
                    tr
                  )
                }
              }
            }}
            pagination={{
              current: page.current,
              pageSize: page.size,
              total: Number(data?.data?.total || 0),
              showSizeChanger: true,
              onChange: (current, size) => setPage({ current: size === page.size ? current : 1, size })
            }}
          />
        </Card>
      </Space>

      <Modal
        open={Boolean(active)}
        title={isZh ? '查看意见反馈' : 'Feedback Details'}
        width={640}
        onCancel={() => {
          if (!saving) setActive(null)
        }}
        footer={[
          <Button key="close" disabled={saving} onClick={() => setActive(null)}>
            {isZh ? '关闭' : 'Close'}
          </Button>,
          active && (
            <Button key="archive" loading={saving} onClick={() => handleToggleArchive(active)}>
              {active.status === 'ARCHIVED' ? (isZh ? '取消归档' : 'Unarchive') : isZh ? '归档' : 'Archive'}
            </Button>
          ),
          <Button key="reply" type="primary" loading={saving} onClick={handleReply}>
            {isZh ? '提交回复' : 'Submit Reply'}
          </Button>
        ]}
      >
        {active && (
          <Space direction="vertical" size="middle" className="w-full">
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="ID">{active.id}</Descriptions.Item>
              <Descriptions.Item label={isZh ? '提交时间' : 'Submitted At'}>{active.createTime}</Descriptions.Item>
              <Descriptions.Item label={isZh ? '客户 ID' : 'Client ID'}>{active.clientId || '--'}</Descriptions.Item>
              <Descriptions.Item label={isZh ? '客户名称' : 'Client Name'}>{active.clientName || '--'}</Descriptions.Item>
              <Descriptions.Item label={isZh ? '联系方式' : 'Contact'} span={2}>
                {active.contact || '--'}
              </Descriptions.Item>
              <Descriptions.Item label={isZh ? '反馈内容' : 'Content'} span={2}>
                <div className="whitespace-pre-wrap">{active.content}</div>
              </Descriptions.Item>
            </Descriptions>
            <div>
              <Typography.Text strong>{isZh ? '处理回复' : 'Reply'}</Typography.Text>
              <Input.TextArea
                className="mt-2"
                rows={4}
                maxLength={1000}
                showCount
                value={replyText}
                placeholder={isZh ? '填写内部处理记录或回复内容...' : 'Enter reply...'}
                onChange={(e) => setReplyText(e.target.value)}
              />
            </div>
          </Space>
        )}
      </Modal>
    </PageContainer>
  )
}
