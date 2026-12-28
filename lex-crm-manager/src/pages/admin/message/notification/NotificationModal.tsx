import { useAccess, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Checkbox, DatePicker, Form, Input, message, Modal, Radio, Select, Space } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useMemo, useRef } from 'react'

import { getClientList } from '@/services/api/crm/customer'
import { submitMessageSend } from '@/services/api/message/messageSend'
import { getMessageTemplateList } from '@/services/api/message/messageTemplate'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'

import { validId } from '../comp/messageForm'
import { PUBLISH_CHANNELS } from '../comp/templateRules'
import {
  getNotificationTimeLocks,
  type NotificationChannel,
  type NotificationRecipientMode,
  type NotificationRecord,
  type NotificationType,
  validateNotificationWindow
} from './logic'

type ModalMode = 'create' | 'edit' | 'copy' | 'view'

type FormValues = {
  templateId?: string
  noticeType: NotificationType
  title: string
  content: string
  publishChannels: NotificationChannel[]
  recipientType: NotificationRecipientMode
  confirmAll?: boolean
  accountGroupId?: string[]
  userUid?: string[]
  startTime?: Dayjs | null
  endTime?: Dayjs | null
  pinned?: boolean
}

type Props = {
  open: boolean
  mode: ModalMode
  record?: NotificationRecord | null
  onClose: () => void
  onSuccess: () => void
}

export default function NotificationModal({ open, mode, record, onClose, onSuccess }: Props) {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const canSend = useAccess().canAction('msg:station-msg')
  const [form] = Form.useForm<FormValues>()
  const submitting = useRef(false)

  const readOnly = mode === 'view'
  const isEdit = mode === 'edit'
  const locks = useMemo(() => (isEdit ? getNotificationTimeLocks(record) : { startLocked: false, endLocked: false }), [isEdit, record])

  const recipientType = Form.useWatch('recipientType', form) as NotificationRecipientMode | undefined
  const { data: templatesRes } = useRequest(() => getMessageTemplateList({ current: 1, size: 200 }), {
    ready: open && !readOnly
  })
  const { data: accountGroupsRes } = useRequest(() => getAccountGroupPageList({ current: 1, size: 500 }), {
    ready: open && !readOnly && recipientType === 'ACCOUNT_TYPE'
  })
  const {
    data: clientsRes,
    run: searchClients,
    loading: clientLoading
  } = useRequest(getClientList, {
    manual: true,
    debounceWait: 300
  })

  const enabledTemplates = useMemo(() => (templatesRes?.data?.records || []).filter((item) => item.sendSwitch), [templatesRes])

  const groupOptions = useMemo(
    () =>
      (accountGroupsRes?.data?.records || [])
        .filter((item) => validId(item.id))
        .map((item) => ({ label: item.groupName || String(item.id), value: String(item.id) })),
    [accountGroupsRes]
  )

  const clientOptions = useMemo(
    () =>
      (clientsRes?.data?.records || [])
        .filter((item) => validId(item.id))
        .map((item) => ({
          label: [item.id, item.userInfo?.name || item.userInfo?.account].filter(Boolean).join(' · '),
          value: String(item.id)
        })),
    [clientsRes]
  )

  useEffect(() => {
    if (!open) return
    if (record) {
      form.setFieldsValue({
        noticeType: record.type,
        title: mode === 'copy' ? `${record.title} (Copy)` : record.title,
        content: record.content || '',
        publishChannels: record.channels.length ? record.channels : ['APP', 'WEB', 'PC'],
        recipientType: record.recipientType,
        accountGroupId: record.accountGroupId ? record.accountGroupId.split(',').filter(Boolean) : undefined,
        userUid: record.userUid ? record.userUid.split(',').filter(Boolean) : undefined,
        startTime: mode === 'copy' ? null : record.startTime ? dayjs(record.startTime) : null,
        endTime: mode === 'copy' ? null : record.endTime ? dayjs(record.endTime) : null,
        pinned: Boolean(record.pinned)
      })
    } else {
      form.setFieldsValue({
        noticeType: 'ANNOUNCEMENT',
        title: '',
        content: '',
        publishChannels: ['APP', 'WEB', 'PC'],
        recipientType: 'ALL_USERS',
        pinned: false,
        startTime: null,
        endTime: null
      })
    }
  }, [open, record, mode, form])

  const handleSubmit = async () => {
    if (readOnly || !canSend || submitting.current) return
    const values = await form.validateFields()
    const windowCheck = validateNotificationWindow(values.startTime, values.endTime, locks)
    if (!windowCheck.valid) {
      const reasonText =
        windowCheck.reason === 'start_past'
          ? isZh
            ? '开始时间必须晚于当前时间'
            : 'Start time must be in the future'
          : windowCheck.reason === 'end_past'
          ? isZh
            ? '结束时间必须晚于当前时间'
            : 'End time must be in the future'
          : isZh
          ? '结束时间必须晚于开始时间'
          : 'End time must be after start time'
      message.error(reasonText)
      return
    }

    if (values.recipientType === 'ALL_USERS' && !values.confirmAll) {
      message.error(isZh ? '请勾选确认向所有客户发送' : 'Please confirm broadcasting to all clients')
      return
    }

    const body: MessageSend.SubmitMessageSendParams = {
      id: isEdit ? record?.id : undefined,
      title: values.title.trim(),
      content: values.content.trim(),
      noticeType: values.noticeType,
      publishChannels: values.publishChannels,
      recipientType: values.recipientType,
      immediateSend: values.startTime ? 'SCHEDULED' : 'IMMEDIATE',
      scheduledTime: values.startTime ? values.startTime.startOf('minute').format('YYYY-MM-DD HH:mm:ss') : undefined,
      endTime: values.endTime ? values.endTime.startOf('minute').format('YYYY-MM-DD HH:mm:ss') : undefined,
      pinned: Boolean(values.pinned),
      templateId: values.templateId
    }

    if (values.recipientType === 'ACCOUNT_TYPE') {
      const ids = (values.accountGroupId || []).filter((id) => validId(id))
      if (!ids.length) {
        message.error(isZh ? '请选择至少一个账户组' : 'Select at least one account group')
        return
      }
      body.accountGroupId = [...new Set(ids)].join(',')
    } else if (values.recipientType === 'CUSTOMER') {
      const ids = (values.userUid || []).filter((id) => validId(id))
      if (!ids.length) {
        message.error(isZh ? '请选择至少一个个人账户' : 'Select at least one account')
        return
      }
      body.userUid = [...new Set(ids)].join(',')
    }

    submitting.current = true
    try {
      const res = await submitMessageSend(body)
      if (!res?.success) {
        message.error(res?.message || (isZh ? '发布失败' : 'Failed to publish notification'))
        return
      }
      message.success(intl.formatMessage({ id: 'common.opSuccess' }))
      onSuccess()
      onClose()
    } finally {
      submitting.current = false
    }
  }

  const modalTitle =
    mode === 'view'
      ? isZh
        ? '查看消息公告'
        : 'View Announcement'
      : mode === 'edit'
      ? isZh
        ? '编辑消息公告'
        : 'Edit Announcement'
      : mode === 'copy'
      ? isZh
        ? '复制消息公告'
        : 'Copy Announcement'
      : isZh
      ? '新增消息公告'
      : 'New Announcement'

  return (
    <Modal
      open={open}
      title={modalTitle}
      width={760}
      destroyOnClose
      onCancel={() => {
        if (!submitting.current) onClose()
      }}
      onOk={readOnly ? onClose : handleSubmit}
      okButtonProps={readOnly ? { style: { display: 'none' } } : undefined}
      okText={isZh ? '保存并发布' : 'Publish'}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
    >
      <Form<FormValues> form={form} layout="vertical" disabled={readOnly}>
        {!readOnly && (
          <Form.Item name="templateId" label={isZh ? '引用已启用模板（可选）' : 'Template (Optional)'}>
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={isZh ? '选择模板以自动填充标题与内容' : 'Select enabled template'}
              options={enabledTemplates.map((item) => ({
                label: item.title || item.code || String(item.id),
                value: String(item.id)
              }))}
              onChange={(templateId) => {
                const tpl = enabledTemplates.find((item) => String(item.id) === String(templateId))
                if (tpl) {
                  form.setFieldsValue({
                    title: tpl.title || form.getFieldValue('title'),
                    content: tpl.content || form.getFieldValue('content')
                  })
                }
              }}
            />
          </Form.Item>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Form.Item name="noticeType" label={isZh ? '公告类型' : 'Notification Type'} rules={[{ required: true }]}>
            <Radio.Group
              options={[
                { label: isZh ? '系统消息' : 'System Message', value: 'SYSTEM' },
                { label: isZh ? '服务公告' : 'Service Announcement', value: 'ANNOUNCEMENT' },
                { label: isZh ? '交易通知（暂无）' : 'Trade Notice (Unavailable)', value: 'TRADE', disabled: true }
              ]}
            />
          </Form.Item>

          <Form.Item
            name="publishChannels"
            label={isZh ? '发布渠道' : 'Publish Channels'}
            rules={[{ required: true, message: isZh ? '请至少选择一个发布渠道' : 'Select at least one channel' }]}
          >
            <Checkbox.Group options={PUBLISH_CHANNELS.map((ch) => ({ label: ch, value: ch }))} />
          </Form.Item>
        </div>

        <Form.Item
          name="title"
          label={isZh ? '标题（English 必填，最多 216 字）' : 'Title (max 216 chars)'}
          rules={[{ required: true, whitespace: true, message: isZh ? '请输入标题' : 'Title is required' }]}
        >
          <Input maxLength={216} showCount />
        </Form.Item>

        <Form.Item
          name="content"
          label={isZh ? '公告内容' : 'Content'}
          rules={[{ required: true, whitespace: true, message: isZh ? '请输入内容' : 'Content is required' }]}
        >
          <Input.TextArea rows={4} maxLength={2000} showCount />
        </Form.Item>

        <Form.Item name="recipientType" label={isZh ? '接收人' : 'Recipients'} rules={[{ required: true }]}>
          <Radio.Group
            options={[
              { label: isZh ? '所有客户' : 'All Clients', value: 'ALL_USERS' },
              { label: isZh ? '账户组' : 'Account Groups', value: 'ACCOUNT_TYPE' },
              { label: isZh ? '个人账户' : 'Individual Accounts', value: 'CUSTOMER' }
            ]}
          />
        </Form.Item>

        {recipientType === 'ALL_USERS' && !readOnly && (
          <Form.Item name="confirmAll" valuePropName="checked">
            <Checkbox>{isZh ? '我确认向所有客户（含游客、不含已销户）广播此消息' : 'I confirm broadcasting to all clients'}</Checkbox>
          </Form.Item>
        )}

        {recipientType === 'ACCOUNT_TYPE' && (
          <Form.Item
            name="accountGroupId"
            label={isZh ? '选择账户组' : 'Account Groups'}
            rules={[{ required: true, message: isZh ? '请选择账户组' : 'Select account groups' }]}
          >
            <Select mode="multiple" showSearch optionFilterProp="label" options={groupOptions} />
          </Form.Item>
        )}

        {recipientType === 'CUSTOMER' && (
          <Form.Item
            name="userUid"
            label={isZh ? '选择个人账户（ID + 姓名搜索）' : 'Individual Accounts'}
            rules={[{ required: true, message: isZh ? '请选择个人账户' : 'Select accounts' }]}
          >
            <Select
              mode="multiple"
              showSearch
              filterOption={false}
              loading={clientLoading}
              options={clientOptions}
              onSearch={(val) => {
                const q = val.trim()
                if (q) searchClients({ current: 1, size: 30, userAccount: q })
              }}
            />
          </Form.Item>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Form.Item
            name="startTime"
            label={
              isZh
                ? `开始时间（留空则立即发布${locks.startLocked ? ' · 已锁定' : ''}）`
                : `Start Time (blank = immediate${locks.startLocked ? ' · Locked' : ''})`
            }
          >
            <DatePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
              disabled={readOnly || locks.startLocked}
              disabledDate={(date) => date.isBefore(dayjs(), 'day')}
            />
          </Form.Item>

          <Form.Item
            name="endTime"
            label={
              isZh
                ? `结束时间（留空则永不过期${locks.endLocked ? ' · 已锁定' : ''}）`
                : `End Time (blank = never expires${locks.endLocked ? ' · Locked' : ''})`
            }
          >
            <DatePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
              disabled={readOnly || locks.endLocked}
              disabledDate={(date) => date.isBefore(dayjs(), 'day')}
            />
          </Form.Item>
        </div>

        <Space>
          <Form.Item name="pinned" valuePropName="checked" className="mb-0">
            <Checkbox>{isZh ? '置顶显示（置顶公告按创建时间倒序排在最前）' : 'Pin to top'}</Checkbox>
          </Form.Item>
        </Space>
      </Form>
    </Modal>
  )
}
