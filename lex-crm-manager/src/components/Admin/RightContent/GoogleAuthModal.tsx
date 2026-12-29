import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  CopyOutlined,
  MobileOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons'
import { FormattedMessage, useIntl, useModel } from '@umijs/max'
import { Input, Spin, Tag } from 'antd'
import { QRCodeCanvas } from 'qrcode.react'
import { useEffect, useState } from 'react'

import Modal from '@/components/Admin/Modal'
import Button from '@/components/Base/Button'
import CodeInput from '@/components/Base/CodeInput'
import useAuthenticator from '@/hooks/useAuthenticator'
import { copyContent } from '@/utils'

type IProps = {
  trigger?: JSX.Element
  open: boolean
  onClose: () => void
}

type UnbindTarget = { kind: 'device'; device: Manager.GoogleAuthDevice } | { kind: 'all' }
type ModalView = { kind: 'default' } | { kind: 'add' } | { kind: 'unbind'; target: UnbindTarget }

const OTP_PATTERN = /^\d{6}$/

function GoogleAuthModal({ open, onClose }: IProps) {
  const intl = useIntl()
  const { initialState } = useModel('@@initialState')
  const currentUser = initialState?.currentUser
  const userId = currentUser?.user_id as string
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [view, setView] = useState<ModalView>({ kind: 'default' })
  const [isOpen, setIsOpen] = useState(false)
  const {
    onCheckUserAuth,
    onRefreshScret,
    onVerifyGoogleScret,
    onReset,
    devices,
    scretInfo,
    isBindGoogleAuth,
    loading,
    submitting,
    error,
    setError
  } = useAuthenticator({ code, requireUnbindCode: true })

  const defaultDeviceLabel = intl.formatMessage({ id: 'mt.googleAuth.defaultDeviceLabel' })
  const isOtpReady = OTP_PATTERN.test(code.trim())

  const resetInputs = () => {
    setCode('')
    setError(false)
  }

  const resolveView = (): { kind: 'list' } | { kind: 'add' } | { kind: 'unbind'; target: UnbindTarget } | { kind: 'unavailable' } => {
    if (view.kind === 'unbind') {
      const { target } = view
      if (target.kind === 'device') {
        const targetId = target.device.id
        if (devices.some((item) => item.id === targetId)) {
          return view
        }
      } else if (isBindGoogleAuth) {
        return view
      }
    }
    if (view.kind === 'add') {
      return view
    }
    if (devices.length > 0) {
      return { kind: 'list' }
    }
    if (isBindGoogleAuth) {
      return { kind: 'unavailable' }
    }
    return { kind: 'add' }
  }

  const activeView = resolveView()

  const handleChangeCode = (value: string) => {
    setCode(value)
    if (error) setError(false)
  }

  const handleOpenAdd = () => {
    resetInputs()
    setLabel('')
    setView({ kind: 'add' })
    onRefreshScret()
  }

  const handleOpenUnbind = (target: UnbindTarget) => {
    resetInputs()
    setView({ kind: 'unbind', target })
  }

  const handleBindSubmit = async () => {
    const ok = await onVerifyGoogleScret(code, label)
    if (ok) {
      resetInputs()
      setLabel('')
      setView({ kind: 'default' })
    }
  }

  const handleUnbindSubmit = async (target: UnbindTarget) => {
    const authenticatorId = target.kind === 'device' ? target.device.id : undefined
    const ok = await onReset(code, authenticatorId)
    if (ok) {
      resetInputs()
      setView({ kind: 'default' })
    }
  }

  useEffect(() => {
    if (isOpen) {
      resetInputs()
      setLabel('')
      setView({ kind: 'default' })
      onCheckUserAuth()
    }
  }, [isOpen, userId])

  useEffect(() => {
    setIsOpen(open)
  }, [open])

  return (
    <Modal
      open={isOpen}
      renderTitle={() => (
        <div className="w-full px-6 pb-4">
          <div className="flex items-center gap-2 text-lg text-primary font-semibold">
            <SafetyCertificateOutlined style={{ color: 'var(--color-brand-primary)' }} />
            <span>Google Authenticator</span>
            {isBindGoogleAuth && (
              <Tag color="success" icon={<CheckCircleFilled />} style={{ marginLeft: 4, borderRadius: 999 }}>
                <FormattedMessage id="mt.yiqiyong" />
                {devices.length > 0 && (
                  <span>
                    {' · '}
                    {intl.formatMessage({ id: 'mt.googleAuth.boundCount' }, { count: devices.length })}
                  </span>
                )}
              </Tag>
            )}
          </div>
          <div className="flex items-center justify-center pt-4">
            <img className="size-[68px]" src="/img/auth2.png" alt="Google Authenticator" />
          </div>
        </div>
      )}
      afterClose={() => {
        resetInputs()
        setLabel('')
        setView({ kind: 'default' })
        onClose?.()
      }}
      hiddenSubmitter
      width={500}
      showHeaderBg
    >
      <Spin spinning={loading}>
        <div className="w-full">
          {activeView.kind === 'list' && (
            <>
              <div
                className="rounded-lg px-4 py-3 mb-4 text-xs text-secondary leading-relaxed"
                style={{
                  background: 'var(--crm-surface-subtle)',
                  border: '1px solid var(--crm-border)'
                }}
              >
                <FormattedMessage id="mt.googleAuth.multiHint" />
              </div>

              <div className="flex flex-col gap-2.5 mb-5" style={{ maxHeight: 280, overflowY: 'auto' }}>
                {devices.map((device) => {
                  const deviceLabel = device.label || defaultDeviceLabel
                  return (
                    <div
                      key={device.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg"
                      style={{
                        background: 'var(--crm-surface-subtle)',
                        border: '1px solid var(--crm-border)'
                      }}
                    >
                      <div className="min-w-0 flex items-start gap-2.5">
                        <MobileOutlined style={{ fontSize: 16, marginTop: 3, color: 'var(--color-brand-primary)', flexShrink: 0 }} />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-primary break-all">{deviceLabel}</div>
                          <div className="text-xs text-secondary mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                            {device.createTime && (
                              <span>
                                {intl.formatMessage({ id: 'mt.googleAuth.bindTime' })}: {device.createTime}
                              </span>
                            )}
                            {device.lastUsedTime && (
                              <span>
                                {intl.formatMessage({ id: 'mt.googleAuth.lastUsedTime' })}: {device.lastUsedTime}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <Button danger size="small" disabled={submitting} onClick={() => handleOpenUnbind({ kind: 'device', device })}>
                        <FormattedMessage id="mt.googleAuth.unbind" />
                      </Button>
                    </div>
                  )
                })}
              </div>

              <Button
                type="primary"
                block
                icon={<PlusOutlined />}
                disabled={submitting}
                style={{ height: 42, fontWeight: 600, fontSize: 15 }}
                onClick={handleOpenAdd}
              >
                <FormattedMessage id="mt.googleAuth.addDevice" />
              </Button>

              {devices.length > 1 && (
                <div className="mt-3 text-center">
                  <Button danger type="link" size="small" disabled={submitting} onClick={() => handleOpenUnbind({ kind: 'all' })}>
                    <FormattedMessage id="mt.googleAuth.unbindAll" />
                  </Button>
                </div>
              )}
            </>
          )}

          {activeView.kind === 'add' && (
            <>
              {devices.length > 0 && (
                <div className="mb-3">
                  <Button
                    type="link"
                    size="small"
                    icon={<ArrowLeftOutlined />}
                    style={{ paddingLeft: 0 }}
                    onClick={() => {
                      resetInputs()
                      setLabel('')
                      setView({ kind: 'default' })
                    }}
                  >
                    <FormattedMessage id="mt.googleAuth.backToList" />
                  </Button>
                </div>
              )}

              <div className="mb-4">
                <div className="text-sm font-semibold text-primary mb-2">
                  <FormattedMessage id="mt.googleAuth.deviceLabel" />
                </div>
                <Input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={64}
                  placeholder={intl.formatMessage({ id: 'mt.googleAuth.deviceLabelPlaceholder' })}
                />
              </div>

              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-primary">
                  <FormattedMessage id="mt.miyao" />
                </span>
                <button
                  type="button"
                  onClick={() => onRefreshScret(label)}
                  className="inline-flex items-center gap-1 text-xs cursor-pointer bg-transparent border-0"
                  style={{ color: 'var(--color-brand-primary)' }}
                >
                  <ReloadOutlined />
                  <span>
                    <FormattedMessage id="mt.googleAuth.refreshKey" />
                  </span>
                </button>
              </div>
              <div
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg mb-4 cursor-pointer"
                style={{
                  background: 'var(--crm-surface-subtle)',
                  border: '1px solid var(--crm-border)'
                }}
                onClick={() => {
                  if (scretInfo?.secret) {
                    copyContent(scretInfo.secret)
                  }
                }}
              >
                <span className="text-sm font-mono tracking-wider text-primary select-all break-all">{scretInfo?.secret || '—'}</span>
                <CopyOutlined style={{ fontSize: 15, color: 'var(--color-brand-primary)', flexShrink: 0 }} />
              </div>

              <div className="text-sm font-semibold text-primary mb-3">
                <FormattedMessage id="mt.miyaoerweima" />
              </div>
              <div className="flex justify-center items-center mb-5">
                {scretInfo?.qrCode && (
                  <div
                    style={{
                      background: '#ffffff',
                      padding: 12,
                      borderRadius: 12,
                      border: '1px solid var(--crm-border)',
                      boxShadow: '0 2px 10px rgba(15, 23, 42, 0.08)',
                      lineHeight: 0
                    }}
                  >
                    <QRCodeCanvas value={scretInfo.qrCode} size={156} fgColor="#000000" bgColor="#ffffff" level="M" includeMargin />
                  </div>
                )}
              </div>

              <div
                className="rounded-lg px-3.5 py-3 mb-5 text-xs leading-relaxed text-secondary"
                style={{
                  background: 'var(--crm-surface-subtle)',
                  border: '1px solid var(--crm-border)'
                }}
              >
                <div className="mb-1">
                  <FormattedMessage id="mt.gugeyanzhengmatishi1" />
                </div>
                <div>
                  <FormattedMessage id="mt.gugeyanzhengmatishi2" />
                </div>
              </div>

              <div className="mb-5 flex items-center justify-center">
                <CodeInput inputMode="numeric" value={code} onChange={handleChangeCode} status={error ? 'error' : ''} />
              </div>

              <Button
                type="primary"
                block
                loading={submitting}
                disabled={!isOtpReady || !scretInfo?.secret}
                style={{ height: 42, fontWeight: 600, fontSize: 15 }}
                onClick={handleBindSubmit}
              >
                <FormattedMessage id="mt.bangdinggugeyanzhengma" />
              </Button>
            </>
          )}

          {activeView.kind === 'unbind' && (
            <>
              <div
                className="rounded-lg px-4 py-3.5 mb-5 text-sm text-secondary leading-relaxed"
                style={{
                  background: 'var(--crm-surface-subtle)',
                  border: '1px solid var(--crm-border)'
                }}
              >
                <div className="font-semibold text-primary mb-1">
                  {activeView.target.kind === 'device'
                    ? intl.formatMessage(
                        { id: 'mt.googleAuth.confirmUnbindTitle' },
                        { label: activeView.target.device.label || defaultDeviceLabel }
                      )
                    : intl.formatMessage({ id: 'mt.googleAuth.confirmUnbindAllTitle' })}
                </div>
                <div className="text-xs">
                  <FormattedMessage
                    id={activeView.target.kind === 'device' ? 'mt.googleAuth.confirmUnbindHint' : 'mt.googleAuth.confirmUnbindAllHint'}
                  />
                </div>
              </div>

              <div className="mb-5 flex items-center justify-center">
                <CodeInput inputMode="numeric" value={code} onChange={handleChangeCode} status={error ? 'error' : ''} />
              </div>

              <div className="flex flex-col gap-2.5">
                <Button
                  danger
                  type="primary"
                  block
                  loading={submitting}
                  disabled={!isOtpReady}
                  style={{ height: 42, fontWeight: 600, fontSize: 15 }}
                  onClick={() => handleUnbindSubmit(activeView.target)}
                >
                  <FormattedMessage id="mt.googleAuth.confirmUnbindAction" />
                </Button>
                <Button
                  block
                  disabled={submitting}
                  style={{ height: 40 }}
                  onClick={() => {
                    resetInputs()
                    setView({ kind: 'default' })
                  }}
                >
                  <FormattedMessage id="common.cancel" />
                </Button>
              </div>
            </>
          )}

          {activeView.kind === 'unavailable' && (
            <>
              <div
                className="rounded-lg px-4 py-3.5 mb-5 text-sm text-secondary leading-relaxed"
                style={{
                  background: 'var(--crm-surface-subtle)',
                  border: '1px solid var(--crm-border)'
                }}
              >
                <FormattedMessage id="mt.googleAuth.listUnavailable" />
              </div>
              <Button type="primary" block style={{ height: 42, fontWeight: 600, fontSize: 15 }} onClick={onCheckUserAuth}>
                <FormattedMessage id="mt.googleAuth.retry" />
              </Button>
              <div className="mt-3 text-center">
                <Button danger type="link" size="small" disabled={submitting} onClick={() => handleOpenUnbind({ kind: 'all' })}>
                  <FormattedMessage id="mt.googleAuth.unbindAll" />
                </Button>
              </div>
            </>
          )}
        </div>
      </Spin>
    </Modal>
  )
}

export default GoogleAuthModal
