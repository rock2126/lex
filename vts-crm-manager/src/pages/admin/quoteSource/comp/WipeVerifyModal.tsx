import { ExclamationCircleOutlined } from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import { Alert, Input, Modal } from 'antd'
import React, { useCallback, useEffect, useState } from 'react'

import { verifyWipeCode, WIPE_VERIFY_CODE } from '../model'

type WipeVerifyModalProps = {
  open: boolean
  title: string
  description: string
  confirmLoading?: boolean
  onCancel: () => void
  onConfirm: (verifyCode: string) => void | Promise<void>
}

export default function WipeVerifyModal({ open, title, description, confirmLoading = false, onCancel, onConfirm }: WipeVerifyModalProps) {
  const intl = useIntl()
  const zh = intl.locale.startsWith('zh')
  const t = useCallback((zhText: string, enText: string) => (zh ? zhText : enText), [zh])

  const [codeInput, setCodeInput] = useState('')

  useEffect(() => {
    if (open) {
      setCodeInput('')
    }
  }, [open])

  const valid = verifyWipeCode(codeInput)

  return (
    <Modal
      title={
        <span className="inline-flex items-center gap-2 text-red-600">
          <ExclamationCircleOutlined />
          {title}
        </span>
      }
      open={open}
      confirmLoading={confirmLoading}
      okText={t('确认删除', 'Confirm Wipe')}
      cancelText={t('取消', 'Cancel')}
      okButtonProps={{ danger: true, disabled: !valid }}
      onCancel={onCancel}
      onOk={() => valid && onConfirm(codeInput)}
      destroyOnClose
    >
      <Alert type="warning" showIcon className="mb-4" message={description} />
      <p className="text-sm text-gray-700 mb-2">
        {t('若确定要执行该操作，请在下方区分大小写输入校验码：', 'To confirm this destructive wipe, type the exact case-sensitive code:')}{' '}
        <strong className="font-mono text-red-600 select-all">{WIPE_VERIFY_CODE}</strong>
      </p>
      <Input
        value={codeInput}
        onChange={(e) => setCodeInput(e.target.value)}
        placeholder={WIPE_VERIFY_CODE}
        status={codeInput && !valid ? 'error' : undefined}
        autoFocus
      />
      {codeInput && !valid && (
        <div className="text-xs text-red-500 mt-1">
          {t(`校验码不匹配，请输入精确的 ${WIPE_VERIFY_CODE}`, `Code mismatch. Enter exact ${WIPE_VERIFY_CODE}`)}
        </div>
      )}
    </Modal>
  )
}
