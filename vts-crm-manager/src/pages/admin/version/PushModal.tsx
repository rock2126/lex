import { getLocale } from '@umijs/max'
import { Alert, DatePicker, Modal, Radio, Space, Tag, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useState } from 'react'

import { pushVersionUpdate } from '@/services/api/version'
import { message } from '@/utils/message'

import { validateScheduledPushTime, type VersionPushMode } from './model'

type PushModalProps = {
  open: boolean
  record?: Version.VersionItem
  onClose: () => void
  reload?: () => void
}

const COPY = {
  'zh-CN': {
    title: '推送更新',
    versionLabel: '目标版本：',
    forceTag: '强制更新',
    normalTag: '普通更新',
    forceNotice: '此版本为强制更新：推送后，所有低于该版本的客户端打开 App 时将弹出无关闭按钮的强更提示，必须升级后方可继续使用。',
    pushType: '推送方式',
    immediate: '立即推送',
    immediateDesc: '点击确认后立即向目标客户端推送，状态变为“已推送”。',
    scheduled: '定时推送',
    scheduledDesc: '选择未来的推送时间（精确到秒），到期前状态为“待推送”。',
    schedulePlaceholder: '请选择未来的推送时间',
    confirm: '确认推送',
    cancel: '取消',
    pushSuccessImmediate: '已立即推送版本更新',
    pushSuccessScheduled: '定时推送已设置'
  },
  'zh-TW': {
    title: '推送更新',
    versionLabel: '目標版本：',
    forceTag: '強制更新',
    normalTag: '普通更新',
    forceNotice: '此版本為強制更新：推送後，所有低於該版本的用戶端開啟 App 時將彈出無關閉按鈕的強更提示，必須升級後方可繼續使用。',
    pushType: '推送方式',
    immediate: '立即推送',
    immediateDesc: '點擊確認後立即向目標用戶端推送，狀態變為「已推送」。',
    scheduled: '定時推送',
    scheduledDesc: '選擇未來的推送時間（精確到秒），到期前狀態為「待推送」。',
    schedulePlaceholder: '請選擇未來的推送時間',
    confirm: '確認推送',
    cancel: '取消',
    pushSuccessImmediate: '已立即推送版本更新',
    pushSuccessScheduled: '定時推送已設定'
  },
  'en-US': {
    title: 'Push Version Update',
    versionLabel: 'Target Version:',
    forceTag: 'Force Update',
    normalTag: 'Optional Update',
    forceNotice: 'This is a mandatory update. Clients below this version will see a non-dismissible upgrade modal until updated.',
    pushType: 'Push Mode',
    immediate: 'Push Now',
    immediateDesc: 'Immediately deliver update notification to clients (status becomes Pushed).',
    scheduled: 'Scheduled Push',
    scheduledDesc: 'Choose a future date/time with second precision (status stays Pending until then).',
    schedulePlaceholder: 'Select future push time',
    confirm: 'Confirm Push',
    cancel: 'Cancel',
    pushSuccessImmediate: 'Version update pushed immediately',
    pushSuccessScheduled: 'Scheduled push configured'
  }
} as const

export default function PushModal({ open, record, onClose, reload }: PushModalProps) {
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const [pushMode, setPushMode] = useState<VersionPushMode>('immediate')
  const [scheduledAt, setScheduledAt] = useState<Dayjs | null>(null)
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string>('')

  useEffect(() => {
    if (open) {
      setPushMode(record?.pushMode || 'immediate')
      setScheduledAt(
        record?.pushMode === 'scheduled' && record.pushTime && dayjs(record.pushTime).isValid()
          ? dayjs(record.pushTime)
          : dayjs().add(1, 'hour')
      )
      setErrorMsg('')
    }
  }, [open, record])

  const handleConfirm = async () => {
    if (!record) return
    const formatted = scheduledAt ? scheduledAt.format('YYYY-MM-DD HH:mm:ss') : ''
    const check = validateScheduledPushTime(pushMode, formatted)
    if (!check.valid) {
      setErrorMsg(check.message || '更新时间只能选择未来的时间')
      return
    }
    setSubmitting(true)
    try {
      const res = await pushVersionUpdate({
        item: record,
        pushMode,
        pushTime: pushMode === 'scheduled' ? formatted : undefined
      })
      if (res?.success) {
        message.info(pushMode === 'immediate' ? t.pushSuccessImmediate : t.pushSuccessScheduled)
        reload?.()
        onClose()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const isForce = record?.status === 'mandatory_update'

  return (
    <Modal
      open={open}
      title={t.title}
      onCancel={onClose}
      onOk={handleConfirm}
      okText={t.confirm}
      cancelText={t.cancel}
      confirmLoading={submitting}
      destroyOnClose
    >
      <Space direction="vertical" size={14} className="w-full">
        <div className="flex items-center justify-between bg-gray-50 px-3 py-2 rounded border border-gray-100">
          <Space>
            <Typography.Text type="secondary">{t.versionLabel}</Typography.Text>
            <Typography.Text strong>
              {record?.name || '--'} {record?.versionNumber ? `(V${record.versionNumber})` : ''}
            </Typography.Text>
            {record?.device && <Tag>{record.device.toUpperCase()}</Tag>}
          </Space>
          <Tag color={isForce ? 'error' : 'processing'}>{isForce ? t.forceTag : t.normalTag}</Tag>
        </div>

        {isForce && <Alert type="error" showIcon message={t.forceNotice} />}

        <div>
          <div className="text-sm font-medium mb-2">{t.pushType}</div>
          <Radio.Group
            value={pushMode}
            onChange={(e) => {
              setPushMode(e.target.value as VersionPushMode)
              setErrorMsg('')
            }}
            className="w-full"
          >
            <Space direction="vertical" size={10} className="w-full">
              <Radio value="immediate">
                <div>
                  <Typography.Text strong>{t.immediate}</Typography.Text>
                  <div className="text-xs text-gray-500">{t.immediateDesc}</div>
                </div>
              </Radio>
              <Radio value="scheduled">
                <div>
                  <Typography.Text strong>{t.scheduled}</Typography.Text>
                  <div className="text-xs text-gray-500">{t.scheduledDesc}</div>
                </div>
              </Radio>
            </Space>
          </Radio.Group>
        </div>

        {pushMode === 'scheduled' && (
          <div>
            <DatePicker
              showTime
              size="large"
              className="w-full"
              format="YYYY-MM-DD HH:mm:ss"
              value={scheduledAt}
              placeholder={t.schedulePlaceholder}
              disabledDate={(current) => Boolean(current && current.isBefore(dayjs().startOf('day')))}
              onChange={(val) => {
                setScheduledAt(val)
                setErrorMsg('')
              }}
            />
          </div>
        )}

        {errorMsg && <Alert type="error" showIcon message={errorMsg} />}
      </Space>
    </Modal>
  )
}
