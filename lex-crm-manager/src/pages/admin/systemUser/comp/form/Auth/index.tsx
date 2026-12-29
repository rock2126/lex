import { ArrowLeftOutlined, CheckCircleFilled, CopyOutlined, MobileOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl, useModel } from '@umijs/max'
import { Form, Input, Popconfirm, Spin, Tag } from 'antd'
import { QRCodeCanvas } from 'qrcode.react'
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'

import Button from '@/components/Base/Button'
import CodeInput from '@/components/Base/CodeInput'
import useAuthenticator from '@/hooks/useAuthenticator'
import { copyContent } from '@/utils'

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: any, allFields: any) => void
  onValuesChange?: (values: any) => void
  initialValues?: Manager.ListItem
}

type UnbindTarget = { kind: 'device'; device: Manager.GoogleAuthDevice } | { kind: 'all' }
type AuthView = { kind: 'default' } | { kind: 'add' } | { kind: 'unbind'; target: UnbindTarget }

const OTP_PATTERN = /^\d{6}$/

export default forwardRef(({ style, onFieldsChange, onValuesChange, initialValues }: IProps, ref) => {
  const intl = useIntl()
  const { initialState } = useModel('@@initialState')
  const [formData, setFormData] = useState<any>({})
  const [form] = Form.useForm()
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [view, setView] = useState<AuthView>({ kind: 'default' })
  const userId = initialValues?.userId as string
  const isSelf = !userId || String(userId) === String(initialState?.currentUser?.user_id || '')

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
  } = useAuthenticator({
    userId,
    code,
    requireUnbindCode: isSelf
  })

  const defaultDeviceLabel = intl.formatMessage({ id: 'mt.googleAuth.defaultDeviceLabel' })
  const isOtpReady = OTP_PATTERN.test(code.trim())

  const resetInputs = () => {
    setCode('')
    setError(false)
    form.setFieldValue('validateCode', '')
  }

  const resolveView = (): { kind: 'list' } | { kind: 'add' } | { kind: 'unbind'; target: UnbindTarget } | { kind: 'unavailable' } => {
    if (isSelf && view.kind === 'unbind') {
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

  useImperativeHandle(ref, () => {
    return form
  })

  useEffect(() => {
    if (userId) {
      resetInputs()
      setLabel('')
      setView({ kind: 'default' })
      onCheckUserAuth()
    }
  }, [userId])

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

  const handleBindSubmit = async () => {
    const ok = await onVerifyGoogleScret(code, label)
    if (ok) {
      resetInputs()
      setLabel('')
      setView({ kind: 'default' })
    }
  }

  const handleDirectUnbind = async (authenticatorId?: string) => {
    const ok = await onReset(undefined, authenticatorId)
    if (ok) {
      resetInputs()
      setView({ kind: 'default' })
    }
  }

  const handleSelfUnbindSubmit = async (target: UnbindTarget) => {
    const authenticatorId = target.kind === 'device' ? target.device.id : undefined
    const ok = await onReset(code, authenticatorId)
    if (ok) {
      resetInputs()
      setView({ kind: 'default' })
    }
  }

  return (
    <Form
      onFinish={async () => {}}
      onFinishFailed={() => {}}
      onValuesChange={async (values) => {
        const newValues = { ...formData, ...values }
        setFormData(newValues)
        onValuesChange?.(newValues)
      }}
      onFieldsChange={(changedFields, allFields) => {
        onFieldsChange?.(changedFields, allFields)
      }}
      initialValues={initialValues}
      form={form}
      layout="vertical"
      style={style}
    >
      <Spin spinning={loading}>
        <div className="flex flex-row gap-x-[36px] w-full items-start">
          <img src="/img/auth2.png" className="size-[72px] shrink-0 mt-1" alt="Google Authenticator" />
          <div className="w-full min-w-0">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-base font-semibold text-primary">Google Authenticator</span>
              {isBindGoogleAuth ? (
                <Tag color="success" icon={<CheckCircleFilled />} style={{ borderRadius: 999 }}>
                  <FormattedMessage id="mt.yiqiyong" />
                  {devices.length > 0 && (
                    <span>
                      {' · '}
                      {intl.formatMessage({ id: 'mt.googleAuth.boundCount' }, { count: devices.length })}
                    </span>
                  )}
                </Tag>
              ) : (
                <Tag style={{ borderRadius: 999 }}>
                  <FormattedMessage id="mt.weiqiyong" />
                </Tag>
              )}
            </div>

            {activeView.kind === 'list' && (
              <>
                <div
                  className="rounded-lg px-3.5 py-2.5 mb-3 text-xs text-secondary leading-relaxed"
                  style={{
                    background: 'var(--crm-surface-subtle)',
                    border: '1px solid var(--crm-border)'
                  }}
                >
                  <FormattedMessage id="mt.googleAuth.multiHint" />
                </div>

                <div className="flex flex-col gap-2.5 mb-4" style={{ maxHeight: 260, overflowY: 'auto' }}>
                  {devices.map((device) => {
                    const deviceLabel = device.label || defaultDeviceLabel
                    return (
                      <div
                        key={device.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg"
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
                        {isSelf ? (
                          <Button
                            danger
                            size="small"
                            disabled={submitting}
                            onClick={() => {
                              resetInputs()
                              setView({ kind: 'unbind', target: { kind: 'device', device } })
                            }}
                          >
                            <FormattedMessage id="mt.googleAuth.unbind" />
                          </Button>
                        ) : (
                          <Popconfirm
                            title={intl.formatMessage({ id: 'mt.googleAuth.confirmUnbindDevicePop' }, { label: deviceLabel })}
                            disabled={submitting}
                            onConfirm={() => handleDirectUnbind(device.id)}
                          >
                            <Button danger size="small" loading={submitting}>
                              <FormattedMessage id="mt.googleAuth.unbind" />
                            </Button>
                          </Popconfirm>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button type="primary" icon={<PlusOutlined />} disabled={submitting} onClick={handleOpenAdd}>
                    <FormattedMessage id="mt.googleAuth.addDevice" />
                  </Button>
                  {devices.length > 1 &&
                    (isSelf ? (
                      <Button
                        danger
                        disabled={submitting}
                        onClick={() => {
                          resetInputs()
                          setView({ kind: 'unbind', target: { kind: 'all' } })
                        }}
                      >
                        <FormattedMessage id="mt.googleAuth.unbindAll" />
                      </Button>
                    ) : (
                      <Popconfirm
                        title={intl.formatMessage({ id: 'mt.googleAuth.confirmUnbindAllTitle' })}
                        disabled={submitting}
                        onConfirm={() => handleDirectUnbind()}
                      >
                        <Button danger loading={submitting}>
                          <FormattedMessage id="mt.googleAuth.unbindAll" />
                        </Button>
                      </Popconfirm>
                    ))}
                </div>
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

                <div className="mb-3 max-w-[420px]">
                  <div className="text-sm font-semibold text-primary mb-1.5">
                    <FormattedMessage id="mt.googleAuth.deviceLabel" />
                  </div>
                  <Input
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    maxLength={64}
                    placeholder={intl.formatMessage({ id: 'mt.googleAuth.deviceLabelPlaceholder' })}
                  />
                </div>

                <div className="flex items-center justify-between max-w-[420px] mb-1.5">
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
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg mb-4 max-w-[420px] cursor-pointer"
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

                <div className="flex flex-wrap items-start gap-6">
                  {scretInfo?.qrCode && (
                    <div>
                      <div className="text-sm font-semibold text-primary mb-2">
                        <FormattedMessage id="mt.miyaoerweima" />
                      </div>
                      <div
                        style={{
                          background: '#ffffff',
                          padding: 10,
                          borderRadius: 12,
                          border: '1px solid var(--crm-border)',
                          lineHeight: 0
                        }}
                      >
                        <QRCodeCanvas value={scretInfo.qrCode} size={142} fgColor="#000000" bgColor="#ffffff" level="M" includeMargin />
                      </div>
                    </div>
                  )}

                  <div className="flex-1 min-w-[260px]">
                    <div
                      className="rounded-lg px-3.5 py-2.5 mb-4 text-xs leading-relaxed text-secondary"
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

                    <div className="mb-4 flex items-center justify-start">
                      <CodeInput inputMode="numeric" value={code} onChange={handleChangeCode} status={error ? 'error' : ''} />
                    </div>

                    <Button
                      type="primary"
                      loading={submitting}
                      disabled={!isOtpReady || !scretInfo?.secret}
                      style={{ height: 40, fontWeight: 600, fontSize: 15, minWidth: 220 }}
                      onClick={handleBindSubmit}
                    >
                      <FormattedMessage id="mt.bangdinggugeyanzhengma" />
                    </Button>
                  </div>
                </div>
              </>
            )}

            {activeView.kind === 'unbind' && (
              <div className="max-w-[440px]">
                <div
                  className="rounded-lg px-4 py-3 mb-4 text-sm text-secondary leading-relaxed"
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

                <div className="mb-4 flex items-center justify-start">
                  <CodeInput inputMode="numeric" value={code} onChange={handleChangeCode} status={error ? 'error' : ''} />
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    danger
                    type="primary"
                    loading={submitting}
                    disabled={!isOtpReady}
                    onClick={() => handleSelfUnbindSubmit(activeView.target)}
                  >
                    <FormattedMessage id="mt.googleAuth.confirmUnbindAction" />
                  </Button>
                  <Button
                    disabled={submitting}
                    onClick={() => {
                      resetInputs()
                      setView({ kind: 'default' })
                    }}
                  >
                    <FormattedMessage id="common.cancel" />
                  </Button>
                </div>
              </div>
            )}

            {activeView.kind === 'unavailable' && (
              <div className="max-w-[440px]">
                <div
                  className="rounded-lg px-4 py-3 mb-4 text-sm text-secondary leading-relaxed"
                  style={{
                    background: 'var(--crm-surface-subtle)',
                    border: '1px solid var(--crm-border)'
                  }}
                >
                  <FormattedMessage id="mt.googleAuth.listUnavailable" />
                </div>
                <div className="flex items-center gap-3">
                  <Button type="primary" onClick={onCheckUserAuth}>
                    <FormattedMessage id="mt.googleAuth.retry" />
                  </Button>
                  {isSelf ? (
                    <Button
                      danger
                      disabled={submitting}
                      onClick={() => {
                        resetInputs()
                        setView({ kind: 'unbind', target: { kind: 'all' } })
                      }}
                    >
                      <FormattedMessage id="mt.googleAuth.unbindAll" />
                    </Button>
                  ) : (
                    <Popconfirm
                      title={intl.formatMessage({ id: 'mt.googleAuth.confirmUnbindAllTitle' })}
                      disabled={submitting}
                      onConfirm={() => handleDirectUnbind()}
                    >
                      <Button danger loading={submitting}>
                        <FormattedMessage id="mt.googleAuth.unbindAll" />
                      </Button>
                    </Popconfirm>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </Spin>
    </Form>
  )
})
