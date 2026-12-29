import { ReloadOutlined } from '@ant-design/icons'
import { useAccess, useIntl, useModel } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Alert, Button, Card, Dropdown, Input, message, Modal, Select, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { type HTMLAttributes, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { AddButton } from '@/components/Base/Button'
import { getEnum } from '@/constants/enum'
import { cancelMessageSend, getMessageSendList, publishNowMessageSend, removeMessageSend } from '@/services/api/message/messageSend'

import { canManageSchedule, hasAudience, recipientIds, validId } from '../comp/messageForm'
import SendModal from '../comp/SendModal'
import { deriveNotificationStatus } from './logic'

type RecordItem = MessageSend.MessageSendListItem
type Editor = { info: RecordItem | null; mode?: 'edit' | 'copy' }

export default function NotificationPage() {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const canManage = useAccess().canAction('msg:station-msg')
  const userId = useModel('@@initialState').initialState?.currentUser?.user_id
  const { MessageRecipientType, MessageSendStatus } = getEnum().Enum
  const [editor, setEditor] = useState<Editor>()
  const [page, setPage] = useState({ current: 1, size: 20 })
  const [title, setTitle] = useState('')
  const [actor, setActor] = useState('')
  const [statuses, setStatuses] = useState<MessageSend.SendStatus[]>([])
  const { data, loading, refresh } = useRequest(
    () =>
      getMessageSendList({
        ...page,
        title: title.trim() || undefined,
        actor: actor.trim() || undefined,
        statuses: statuses.join(',') || undefined
      }),
    { ready: canManage, refreshDeps: [page, title, actor, statuses] }
  )
  const records = data?.success ? data.data?.records || [] : []
  const resetPage = () => setPage((prev) => ({ ...prev, current: 1 }))

  const confirm = (item: RecordItem, action: 'cancel' | 'publish' | 'delete') => {
    if (!canManage || !item.id || !validId(item.id)) return
    const id = item.id
    const options = {
      cancel: { title: isZh ? '确认取消定时发送？' : 'Cancel scheduled send?', request: cancelMessageSend },
      publish: {
        title: isZh ? '确认将这条公告加入立即发送队列？' : 'Queue this announcement for immediate delivery?',
        request: publishNowMessageSend
      },
      delete: { title: isZh ? '确认删除发送记录？' : 'Delete this send record?', request: removeMessageSend }
    }[action]
    Modal.confirm({
      title: options.title,
      content: item.title,
      onOk: async () => {
        const result = await options.request({ id })
        if (result?.success) message.success(intl.formatMessage({ id: 'common.opSuccess' }))
        else message.error(result?.message || (isZh ? '操作失败，请检查发送状态' : 'Request failed. Check the delivery status.'))
        refresh()
      }
    })
  }

  const actions = (item: RecordItem) => {
    const scheduled = canManageSchedule(item, userId)
    const valid = hasAudience(item)
    return [
      { key: 'view', label: isZh ? '查看' : 'View', onClick: () => setEditor({ info: item }) },
      ...(valid ? [{ key: 'copy', label: isZh ? '复制' : 'Copy', onClick: () => setEditor({ mode: 'copy', info: item }) }] : []),
      ...(scheduled && valid
        ? [
            { key: 'edit', label: isZh ? '编辑' : 'Edit', onClick: () => setEditor({ mode: 'edit', info: item }) },
            { key: 'publish', label: isZh ? '立即发布' : 'Publish now', onClick: () => confirm(item, 'publish') }
          ]
        : []),
      ...(scheduled ? [{ key: 'cancel', label: isZh ? '取消发送' : 'Cancel', onClick: () => confirm(item, 'cancel') }] : []),
      ...(validId(item.id) && item.status !== 'SENDING'
        ? [{ key: 'delete', label: isZh ? '删除' : 'Delete', onClick: () => confirm(item, 'delete') }]
        : [])
    ]
  }

  const columns: ColumnsType<RecordItem> = [
    {
      title: isZh ? '标题' : 'Title',
      dataIndex: 'title',
      ellipsis: true,
      width: 240,
      render: (_, item) => <Typography.Link onClick={() => setEditor({ info: item })}>{item.title || '--'}</Typography.Link>
    },
    {
      title: isZh ? '状态' : 'Status',
      dataIndex: 'status',
      width: 110,
      render: (_, item) => {
        const status = deriveNotificationStatus(item)
        if (!item.status || status === 'UNKNOWN') return '--'
        const color = { PENDING: 'processing', PUBLISHED: 'success', FAILED: 'error', CANCELLED: 'warning', EXPIRED: 'default' }[status]
        return <Tag color={color}>{MessageSendStatus[item.status].text}</Tag>
      }
    },
    {
      title: isZh ? '接收人' : 'Recipients',
      dataIndex: 'recipientType',
      ellipsis: true,
      width: 210,
      render: (_, item) =>
        item.recipientType && hasAudience(item)
          ? [MessageRecipientType[item.recipientType].text, recipientIds(item)].filter(Boolean).join(' · ')
          : isZh
          ? '接收范围未知'
          : 'Unknown recipients'
    },
    { title: isZh ? '计划发送时间' : 'Scheduled time', dataIndex: 'scheduledTime', width: 170 },
    { title: isZh ? '发布人' : 'Publisher', dataIndex: 'account', width: 130 },
    {
      title: isZh ? '操作' : 'Actions',
      fixed: 'right',
      width: 270,
      render: (_, item) => (
        <Space wrap>
          {actions(item).map(({ key, label, onClick }) => (
            <Typography.Link key={key} type={key === 'delete' ? 'danger' : undefined} onClick={onClick}>
              {label}
            </Typography.Link>
          ))}
        </Space>
      )
    }
  ]

  return (
    <PageContainer pageBgColorMode="gray" pageTitle={isZh ? '消息通知' : 'Broadcast Notifications'}>
      {!canManage ? (
        <Alert type="warning" message={isZh ? '需要站内信权限才能管理消息公告' : 'In-app message permission is required.'} />
      ) : (
        <Space direction="vertical" size="middle" className="w-full">
          <Alert
            type="info"
            showIcon
            message={
              isZh
                ? '公告通过站内信发送，暂不支持置顶、分类、选择终端或设置过期时间。'
                : 'Announcements use in-app messages. Pinning, categories, device selection and expiration are unavailable.'
            }
          />
          <Card size="small">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Space wrap>
                <Input
                  allowClear
                  style={{ width: 200 }}
                  placeholder={isZh ? '搜索标题' : 'Search title'}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    resetPage()
                  }}
                />
                <Input
                  allowClear
                  style={{ width: 235 }}
                  placeholder={isZh ? '发布人账号 / 接收人或组 ID' : 'Publisher / Recipient or group ID'}
                  value={actor}
                  onChange={(e) => {
                    setActor(e.target.value)
                    resetPage()
                  }}
                />
                <Select
                  mode="multiple"
                  allowClear
                  style={{ minWidth: 180 }}
                  placeholder={isZh ? '状态不限' : 'Any status'}
                  value={statuses}
                  onChange={(values) => {
                    setStatuses(values)
                    resetPage()
                  }}
                  options={Object.entries(MessageSendStatus).map(([value, meta]) => ({ value, label: meta.text }))}
                />
                <Button
                  onClick={() => {
                    setTitle('')
                    setActor('')
                    setStatuses([])
                    resetPage()
                  }}
                >
                  {isZh ? '重置' : 'Reset'}
                </Button>
                <Button icon={<ReloadOutlined />} onClick={refresh}>
                  {isZh ? '刷新' : 'Refresh'}
                </Button>
              </Space>
              <AddButton onClick={() => setEditor({ info: null })}>{isZh ? '新增消息公告' : 'New Announcement'}</AddButton>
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
            <Table<RecordItem>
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
                      <Dropdown trigger={['contextMenu']} menu={{ items: actions(row) }}>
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
                total: data?.success ? Number(data.data?.total ?? records.length) : 0,
                showSizeChanger: true,
                onChange: (current, size) => setPage({ current: size === page.size ? current : 1, size })
              }}
            />
          </Card>
        </Space>
      )}
      {editor && <SendModal channel="station-msg" {...editor} onClose={() => setEditor(undefined)} reload={refresh} />}
    </PageContainer>
  )
}
