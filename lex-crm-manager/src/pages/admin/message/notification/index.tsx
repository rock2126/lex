import { PushpinFilled, PushpinOutlined, ReloadOutlined } from '@ant-design/icons'
import { useAccess, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Alert, Button, Card, Dropdown, Input, message, Modal, Select, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { type HTMLAttributes, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { AddButton } from '@/components/Base/Button'
import {
  cancelMessageSend,
  getMessageSendList,
  publishNowMessageSend,
  removeMessageSend,
  togglePinMessageSend
} from '@/services/api/message/messageSend'

import {
  canCancelNotification,
  canPublishNow,
  deriveNotificationStatus,
  type NotificationChannel,
  type NotificationRecord,
  type NotificationStatus,
  type NotificationType,
  sortNotifications
} from './logic'
import NotificationModal from './NotificationModal'

const STATUS_META: Record<NotificationStatus, { zh: string; en: string; color: string }> = {
  PENDING: { zh: '待发布', en: 'Pending', color: 'processing' },
  PUBLISHED: { zh: '已发布', en: 'Published', color: 'success' },
  CANCELLED: { zh: '已取消', en: 'Cancelled', color: 'warning' },
  EXPIRED: { zh: '已过期', en: 'Expired', color: 'default' }
}

const TYPE_META: Record<NotificationType, { zh: string; en: string; color: string }> = {
  SYSTEM: { zh: '系统消息', en: 'System', color: 'blue' },
  ANNOUNCEMENT: { zh: '服务公告', en: 'Announcement', color: 'purple' },
  TRADE: { zh: '交易通知', en: 'Trade', color: 'geekblue' }
}

function toRecord(item: MessageSend.MessageSendListItem): NotificationRecord {
  const status = deriveNotificationStatus(item)
  const channels: NotificationChannel[] = item.publishChannels?.length ? item.publishChannels : ['APP', 'WEB', 'PC']
  const recipientType = item.recipientType === 'ACCOUNT_TYPE' || item.recipientType === 'CUSTOMER' ? item.recipientType : 'ALL_USERS'
  const recipients =
    recipientType === 'ALL_USERS' ? 'ALL' : recipientType === 'ACCOUNT_TYPE' ? item.accountGroupId || '--' : item.userUid || '--'
  return {
    id: String(item.id || ''),
    title: item.title || '',
    content: item.content,
    type: item.noticeType || 'ANNOUNCEMENT',
    channels,
    status,
    recipientType,
    recipients,
    accountGroupId: item.accountGroupId,
    userUid: item.userUid,
    startTime: item.scheduledTime || item.createTime,
    endTime: item.endTime,
    pinned: Boolean(item.pinned),
    publisher: item.account || item.createUser || '--',
    createTime: item.createTime,
    raw: item
  }
}

export default function NotificationPage() {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const access = useAccess()
  const canManage = access.canAction('msg:station-msg')

  const [page, setPage] = useState({ current: 1, size: 20 })
  const [titleFilter, setTitleFilter] = useState('')
  const [actorFilter, setActorFilter] = useState('')
  const [typesFilter, setTypesFilter] = useState<NotificationType[]>([])
  const [statusesFilter, setStatusesFilter] = useState<NotificationStatus[]>([])
  const [modalState, setModalState] = useState<{
    open: boolean
    mode: 'create' | 'edit' | 'copy' | 'view'
    record?: NotificationRecord | null
  }>({ open: false, mode: 'create', record: null })

  const { data, loading, refresh } = useRequest(
    () =>
      getMessageSendList({
        current: page.current,
        size: page.size,
        title: titleFilter.trim() || undefined
      }),
    { refreshDeps: [page, titleFilter] }
  )

  const records = useMemo(() => {
    const rawList = data?.success ? data.data?.records || [] : []
    const mapped = rawList.map(toRecord)
    const filtered = mapped.filter((item) => {
      if (typesFilter.length && !typesFilter.includes(item.type)) return false
      if (statusesFilter.length && !statusesFilter.includes(item.status)) return false
      if (actorFilter.trim()) {
        const q = actorFilter.trim().toLowerCase()
        const hay = `${item.publisher || ''} ${item.recipients || ''} ${item.accountGroupId || ''} ${item.userUid || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
    return sortNotifications(filtered)
  }, [data, typesFilter, statusesFilter, actorFilter])

  const handleTogglePin = async (record: NotificationRecord) => {
    if (!canManage) return
    const res = await togglePinMessageSend({ id: record.id, pinned: !record.pinned })
    if (!res?.success) {
      message.error(res?.message || (isZh ? '置顶操作失败，请确认服务端接口已支持' : 'Pin toggle failed'))
      return
    }
    message.success(intl.formatMessage({ id: 'common.opSuccess' }))
    refresh()
  }

  const handlePublishNow = (record: NotificationRecord) => {
    if (!canManage || !canPublishNow(record.status)) return
    Modal.confirm({
      title: isZh ? '确认立即发布该公告？' : 'Publish this scheduled announcement now?',
      onOk: async () => {
        const res = await publishNowMessageSend({ id: record.id })
        if (!res?.success) {
          message.error(res?.message || (isZh ? '立即发布失败' : 'Publish failed'))
          return
        }
        message.success(intl.formatMessage({ id: 'common.opSuccess' }))
        refresh()
      }
    })
  }

  const handleCancel = (record: NotificationRecord) => {
    if (!canManage || !canCancelNotification(record.status)) return
    Modal.confirm({
      title: isZh ? '确认取消发布该公告？' : 'Cancel this announcement?',
      onOk: async () => {
        const res = await cancelMessageSend({ id: record.id })
        if (!res?.success) {
          message.error(res?.message || (isZh ? '取消发布失败' : 'Cancel publish failed'))
          return
        }
        message.success(intl.formatMessage({ id: 'common.opSuccess' }))
        refresh()
      }
    })
  }

  const handleDelete = (record: NotificationRecord) => {
    if (!canManage) return
    Modal.confirm({
      title: isZh ? '确认删除该消息公告？' : 'Delete this notification?',
      onOk: async () => {
        const res = await removeMessageSend({ id: record.id })
        if (!res?.success) {
          message.error(res?.message || (isZh ? '删除失败' : 'Delete failed'))
          return
        }
        message.success(intl.formatMessage({ id: 'common.opSuccess' }))
        refresh()
      }
    })
  }

  const rowMenu = (record: NotificationRecord) => ({
    items: [
      { key: 'view', label: isZh ? '查看' : 'View', onClick: () => setModalState({ open: true, mode: 'view', record }) },
      ...(canManage
        ? [
            { key: 'edit', label: isZh ? '编辑' : 'Edit', onClick: () => setModalState({ open: true, mode: 'edit', record }) },
            { key: 'copy', label: isZh ? '复制' : 'Copy', onClick: () => setModalState({ open: true, mode: 'copy', record }) },
            {
              key: 'pin',
              label: record.pinned ? (isZh ? '取消置顶' : 'Unpin') : isZh ? '置顶' : 'Pin',
              onClick: () => handleTogglePin(record)
            },
            ...(canPublishNow(record.status)
              ? [{ key: 'publish', label: isZh ? '立即发布' : 'Publish Now', onClick: () => handlePublishNow(record) }]
              : []),
            ...(canCancelNotification(record.status)
              ? [{ key: 'cancel', label: isZh ? '取消发布' : 'Cancel Publish', onClick: () => handleCancel(record) }]
              : []),
            { key: 'delete', label: isZh ? '删除' : 'Delete', danger: true, onClick: () => handleDelete(record) }
          ]
        : [])
    ]
  })

  const columns: ColumnsType<NotificationRecord> = [
    {
      title: isZh ? '类型' : 'Type',
      dataIndex: 'type',
      fixed: 'left',
      width: 130,
      render: (_, record) => {
        const meta = TYPE_META[record.type]
        return (
          <Space size={4}>
            {record.pinned && <PushpinFilled style={{ color: '#fa8c16' }} />}
            <Tag color={meta.color}>{isZh ? meta.zh : meta.en}</Tag>
          </Space>
        )
      }
    },
    {
      title: isZh ? '渠道' : 'Channels',
      dataIndex: 'channels',
      width: 140,
      render: (channels: NotificationChannel[]) => (
        <Space size={4} wrap>
          {channels.map((ch) => (
            <Tag key={ch}>{ch}</Tag>
          ))}
        </Space>
      )
    },
    {
      title: isZh ? '状态' : 'Status',
      dataIndex: 'status',
      width: 110,
      render: (status: NotificationStatus) => {
        const meta = STATUS_META[status]
        return <Tag color={meta.color}>{isZh ? meta.zh : meta.en}</Tag>
      }
    },
    {
      title: isZh ? '标题' : 'Title',
      dataIndex: 'title',
      ellipsis: true,
      width: 240,
      render: (title: string, record) => (
        <Typography.Link onClick={() => setModalState({ open: true, mode: 'view', record })}>{title || '--'}</Typography.Link>
      )
    },
    {
      title: isZh ? '接收人' : 'Recipients',
      dataIndex: 'recipients',
      width: 180,
      ellipsis: true,
      render: (_, record) =>
        record.recipientType === 'ALL_USERS'
          ? isZh
            ? '所有客户'
            : 'All Clients'
          : record.recipientType === 'ACCOUNT_TYPE'
          ? `${isZh ? '账户组' : 'Groups'}: ${record.accountGroupId || '--'}`
          : `${isZh ? '个人账户' : 'Accounts'}: ${record.userUid || '--'}`
    },
    {
      title: isZh ? '发布时间' : 'Publish Time',
      dataIndex: 'startTime',
      width: 170,
      render: (val?: string) => val || '--'
    },
    {
      title: isZh ? '发布人' : 'Publisher',
      dataIndex: 'publisher',
      width: 120
    },
    {
      title: isZh ? '操作' : 'Actions',
      key: 'actions',
      fixed: 'right',
      width: 240,
      render: (_, record) => (
        <Space size="small" wrap>
          <a onClick={() => setModalState({ open: true, mode: canManage ? 'edit' : 'view', record })}>
            {canManage ? (isZh ? '编辑' : 'Edit') : isZh ? '查看' : 'View'}
          </a>
          {canManage && (
            <>
              <a onClick={() => setModalState({ open: true, mode: 'copy', record })}>{isZh ? '复制' : 'Copy'}</a>
              <a onClick={() => handleTogglePin(record)}>
                {record.pinned ? <PushpinFilled /> : <PushpinOutlined />}{' '}
                {record.pinned ? (isZh ? '取消置顶' : 'Unpin') : isZh ? '置顶' : 'Pin'}
              </a>
              {canPublishNow(record.status) && <a onClick={() => handlePublishNow(record)}>{isZh ? '发布' : 'Publish'}</a>}
              {canCancelNotification(record.status) && (
                <a className="!text-amber-600" onClick={() => handleCancel(record)}>
                  {isZh ? '取消发布' : 'Cancel'}
                </a>
              )}
              <a className="!text-red-500" onClick={() => handleDelete(record)}>
                {isZh ? '删除' : 'Delete'}
              </a>
            </>
          )}
        </Space>
      )
    }
  ]

  return (
    <PageContainer pageBgColorMode="gray" pageTitle={isZh ? '消息通知' : 'Broadcast Notifications'}>
      <Space direction="vertical" size="middle" className="w-full">
        <Card size="small">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Space wrap>
              <Input
                allowClear
                style={{ width: 200 }}
                placeholder={isZh ? '搜索标题' : 'Search title'}
                value={titleFilter}
                onChange={(e) => {
                  setTitleFilter(e.target.value)
                  setPage((prev) => ({ ...prev, current: 1 }))
                }}
              />
              <Input
                allowClear
                style={{ width: 220 }}
                placeholder={isZh ? '发布人 / 接收人 / 账户组' : 'Publisher / Recipient / Group'}
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
              />
              <Select
                mode="multiple"
                allowClear
                style={{ minWidth: 170 }}
                placeholder={isZh ? '所有类型' : 'All types'}
                value={typesFilter}
                onChange={setTypesFilter}
                options={[
                  { label: isZh ? '系统消息' : 'System', value: 'SYSTEM' },
                  { label: isZh ? '服务公告' : 'Announcement', value: 'ANNOUNCEMENT' }
                ]}
              />
              <Select
                mode="multiple"
                allowClear
                style={{ minWidth: 180 }}
                placeholder={isZh ? '状态不限' : 'Any status'}
                value={statusesFilter}
                onChange={setStatusesFilter}
                options={(Object.keys(STATUS_META) as NotificationStatus[]).map((key) => ({
                  label: isZh ? STATUS_META[key].zh : STATUS_META[key].en,
                  value: key
                }))}
              />
              <Button
                onClick={() => {
                  setTitleFilter('')
                  setActorFilter('')
                  setTypesFilter([])
                  setStatusesFilter([])
                  setPage({ current: 1, size: 20 })
                }}
              >
                {isZh ? '重置' : 'Reset'}
              </Button>
              <Button icon={<ReloadOutlined />} onClick={refresh}>
                {isZh ? '刷新' : 'Refresh'}
              </Button>
            </Space>

            {canManage && (
              <AddButton onClick={() => setModalState({ open: true, mode: 'create', record: null })}>
                {isZh ? '新增消息公告' : 'New Announcement'}
              </AddButton>
            )}
          </div>
        </Card>

        {!loading && data && !data.success && (
          <Alert
            type="error"
            message={data.message || (isZh ? '获取消息通知列表失败' : 'Failed to load notifications')}
            action={<Button onClick={refresh}>{isZh ? '重试' : 'Retry'}</Button>}
          />
        )}

        <Card size="small">
          <Table<NotificationRecord>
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
              total: Number(data?.data?.total || records.length),
              showSizeChanger: true,
              onChange: (current, size) => setPage({ current: size === page.size ? current : 1, size })
            }}
          />
        </Card>
      </Space>

      <NotificationModal
        open={modalState.open}
        mode={modalState.mode}
        record={modalState.record}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        onSuccess={refresh}
      />
    </PageContainer>
  )
}
