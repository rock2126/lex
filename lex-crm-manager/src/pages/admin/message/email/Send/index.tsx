import { FormattedMessage, useAccess, useIntl } from '@umijs/max'
import { message, Modal, Space, Tag } from 'antd'
import { useRef, useState } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import { cancelEmailSend, getEmailSendList, removeEmailSend } from '@/services/api/email/emailSend'

import SendModal from '../../comp/SendModal'
import { canCancelEmailSend, getAllowedEmailSendActions, normalizeEmailSendStatus } from '../../comp/templateRules'
import { getColumns } from './tableConfig'

type Stats = { sent: number; failed: number }

export default function List() {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const access = useAccess()
  const canSend = access.canAction('msg:email')
  const tableRef = useRef<Instance>(null)
  const [modalInfo, setModalInfo] = useState<EmailSend.EmailSendListItem | null>()
  const [stats, setStats] = useState<Stats>({ sent: 0, failed: 0 })
  const reload = () => tableRef.current?.action?.reload?.()

  const handleCancelScheduled = (record: EmailSend.EmailSendListItem) => {
    if (!record.id || !canCancelEmailSend(record.status, record.immediateSend)) return
    Modal.confirm({
      title: isZh ? '确认取消该定时邮件发送？' : 'Cancel this scheduled email?',
      content: isZh ? '取消后将不再触发定时发送任务。' : 'This scheduled dispatch will not be sent.',
      onOk: async () => {
        const res = await cancelEmailSend({ id: record.id as string })
        if (res?.success) {
          message.success(intl.formatMessage({ id: 'common.opSuccess' }))
          reload()
        } else {
          message.error(res?.message || (isZh ? '取消失败，服务端未支持或拒绝该操作' : 'Failed to cancel scheduled send'))
        }
      }
    })
  }

  return (
    <>
      <StandardTable
        columns={getColumns()}
        showOptionColumn
        tableExtraRender={() => (
          <Space size="middle">
            <Space size="small">
              <Tag color="success">
                {isZh ? '已发送' : 'Sent'}: {stats.sent}
              </Tag>
              <Tag color="error">
                {isZh ? '发送失败' : 'Failed'}: {stats.failed}
              </Tag>
            </Space>
            {canSend && (
              <AddButton
                onClick={() => {
                  setModalInfo(null)
                }}
              >
                <FormattedMessage id="mt.xinzengfasongyoujian" />
              </AddButton>
            )}
          </Space>
        )}
        renderEditBtn={(record) => {
          const actions = getAllowedEmailSendActions(record.status, record.immediateSend)
          const canEdit = canSend && actions.includes('edit')
          const canCancel = canSend && canCancelEmailSend(record.status, record.immediateSend)
          return (
            <Space size="small">
              <a
                className="!text-primary text-sm font-medium"
                onClick={() => {
                  setModalInfo(record)
                }}
              >
                {canEdit ? <FormattedMessage id="common.bianji" /> : <FormattedMessage id="common.chakan" />}
              </a>
              {canCancel && (
                <a className="!text-amber-600 text-sm font-medium" onClick={() => handleCancelScheduled(record)}>
                  {isZh ? '取消发送' : 'Cancel'}
                </a>
              )}
            </Space>
          )
        }}
        action={{
          query: async (params) => {
            const res = await getEmailSendList(params)
            if (res?.success && res.data?.records) {
              let sent = 0
              let failed = 0
              for (const item of res.data.records) {
                const st = normalizeEmailSendStatus(item.status, item.immediateSend)
                if (st === 'SUCCESS') sent += 1
                else if (st === 'FAIL') failed += 1
              }
              setStats({ sent, failed })
            }
            return res
          },
          del: canSend
            ? async (params) => {
                const res = await removeEmailSend(params)
                return res
              }
            : undefined
        }}
        ref={tableRef}
      />
      {modalInfo !== undefined && <SendModal channel="email" info={modalInfo} reload={reload} onClose={() => setModalInfo(undefined)} />}
    </>
  )
}
