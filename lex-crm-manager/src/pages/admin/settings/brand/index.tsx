import { BgColorsOutlined, ReloadOutlined, SaveOutlined, UploadOutlined } from '@ant-design/icons'
import type { UploadProps } from 'antd'
import { Alert, Button, Card, Col, Divider, Form, Input, message, Radio, Row, Space, Switch, Tag, Typography, Upload } from 'antd'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { fileUpload } from '@/services/api/common'
import { getBrandSettings, getImDeskBrandStatus, saveBrandSettings, saveImDeskBrandStatus } from '@/services/api/settings'

import {
  BRAND_TITLE_MAX_LENGTH,
  type BrandSettingsConfig,
  type BrandThemeTokens,
  DEFAULT_BRAND_SETTINGS,
  generateBrandThemeCss,
  isValidHexColor,
  previewLabelColor,
  validateBrandLogoFile,
  validateBrandSettings
} from './model'

const { Text, Title } = Typography

type LogoFieldKey = 'logoLightUrl' | 'logoDarkUrl' | 'loginLogoUrl'

const COLOR_FIELDS: ReadonlyArray<{ key: keyof BrandThemeTokens; label: string; cssVar: string }> = [
  { key: 'brandPrimary', label: '品牌主色', cssVar: '--brand-primary' },
  { key: 'brandHover', label: '悬浮态色', cssVar: '--brand-hover' },
  { key: 'brandPress', label: '按压态色', cssVar: '--brand-press' },
  { key: 'textBrand', label: '品牌文字色', cssVar: '--text-brand' }
]

export default function BrandSettingsPage() {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingKey, setUploadingKey] = useState<LogoFieldKey | null>(null)
  const [pendingBackend, setPendingBackend] = useState(false)
  const [imDeskPending, setImDeskPending] = useState(false)
  const [backendError, setBackendError] = useState<string | undefined>(undefined)

  const [config, setConfig] = useState<BrandSettingsConfig>(DEFAULT_BRAND_SETTINGS)
  const [previewMode, setPreviewMode] = useState<'light' | 'dark'>('light')

  const loadConfig = useCallback(async () => {
    setLoading(true)
    const brandCode = config.imBrandCode || 'default'
    const [res, imRes] = await Promise.all([getBrandSettings(), getImDeskBrandStatus(brandCode)])

    if (res.pendingBackend) {
      setPendingBackend(true)
      setBackendError(res.message)
    } else if (res.success && res.data) {
      setPendingBackend(false)
      setBackendError(undefined)
      setConfig((prev) => ({
        ...DEFAULT_BRAND_SETTINGS,
        ...prev,
        ...res.data,
        lightTheme: { ...DEFAULT_BRAND_SETTINGS.lightTheme, ...(res.data?.lightTheme || {}) },
        darkTheme: { ...DEFAULT_BRAND_SETTINGS.darkTheme, ...(res.data?.darkTheme || {}) }
      }))
    } else {
      setPendingBackend(false)
      setBackendError(res.message || '加载品牌设置失败')
    }

    if (imRes.pendingBackend) {
      setImDeskPending(true)
    } else if (imRes.success && typeof imRes.data === 'boolean') {
      setImDeskPending(false)
      setConfig((prev) => ({ ...prev, imAiEnabled: imRes.data }))
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    loadConfig()
  }, [loadConfig])

  const handleUploadLogo =
    (field: LogoFieldKey): NonNullable<UploadProps['customRequest']> =>
    async (options) => {
      const file = options.file as File
      const validation = validateBrandLogoFile(file.name, file.size)
      if (!validation.valid) {
        message.error(validation.message || '图片校验失败')
        options.onError?.(new Error(validation.message || 'Invalid logo'))
        return
      }
      setUploadingKey(field)
      try {
        const formData = new FormData()
        formData.append('file', file)
        const res = await fileUpload(formData)
        if (!res?.success || !res?.data?.link) {
          const errMsg = res?.msg || res?.message || '上传 Logo 失败'
          message.error(errMsg)
          options.onError?.(new Error(errMsg))
          return
        }
        setConfig((prev) => ({ ...prev, [field]: res.data!.link }))
        message.success('Logo 上传成功')
        options.onSuccess?.(res.data)
      } catch (error) {
        message.error('上传 Logo 发生异常')
        options.onError?.(error as Error)
      } finally {
        setUploadingKey(null)
      }
    }

  const updateThemeToken = (mode: 'lightTheme' | 'darkTheme', key: keyof BrandThemeTokens, value: string) => {
    setConfig((prev) => ({
      ...prev,
      [mode]: {
        ...prev[mode],
        [key]: value
      }
    }))
  }

  const handleSave = async () => {
    const check = validateBrandSettings(config)
    if (!check.valid) {
      message.error(check.message || '品牌设置校验未通过')
      return
    }
    setSaving(true)
    const res = await saveBrandSettings(config)
    if (!res.success) {
      setSaving(false)
      message.error(res.message || '保存品牌设置失败')
      return
    }

    if (config.imBrandCode && !imDeskPending) {
      const imRes = await saveImDeskBrandStatus(config.imBrandCode, Boolean(config.imAiEnabled))
      if (!imRes.success && !imRes.pendingBackend) {
        message.warning(imRes.message || '品牌外观已保存，但客服 AI 开关同步失败')
      }
    }

    setSaving(false)
    message.success('品牌设置已保存')
  }

  const activeTheme = previewMode === 'light' ? config.lightTheme : config.darkTheme
  const activeLogo = previewMode === 'light' ? config.logoLightUrl : config.logoDarkUrl || config.logoLightUrl
  const generatedCss = useMemo(() => generateBrandThemeCss(config), [config])

  return (
    <PageContainer pageBgColorMode="gray">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {pendingBackend ? (
          <Alert
            type="warning"
            showIcon
            message="品牌设置后端接口待接入（Wave-3 `/api/blade-system/brand/*` 返回 404）"
            description="支持品牌配置（浅/深色公司 LOGO 72×80、登录页 LOGO 96×96、后台名称、浅/深色主题变量及实时预览，并可联动 im-manager `/desk/brand`）。保存操作保持失败关闭。"
          />
        ) : backendError ? (
          <Alert type="error" showIcon message={backendError} />
        ) : null}

        <Row gutter={16} align="top">
          <Col xs={24} lg={14}>
            <Card
              loading={loading}
              title={
                <Space>
                  <BgColorsOutlined />
                  <span>品牌设置</span>
                </Space>
              }
              extra={
                <Space>
                  <Button icon={<ReloadOutlined />} onClick={loadConfig} loading={loading}>
                    刷新
                  </Button>
                  <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
                    保存品牌设置
                  </Button>
                </Space>
              }
            >
              <Form layout="vertical">
                <Form.Item label="后台名称" required extra="将同步更新左侧菜单标题、欢迎文案与浏览器页签标题（不包含动态 favicon）">
                  <Input
                    value={config.systemTitle}
                    maxLength={BRAND_TITLE_MAX_LENGTH}
                    showCount
                    onChange={(e) => setConfig((prev) => ({ ...prev, systemTitle: e.target.value }))}
                    placeholder={DEFAULT_BRAND_SETTINGS.systemTitle}
                  />
                </Form.Item>

                <Divider orientation="left">品牌 LOGO</Divider>
                <Row gutter={16}>
                  {(
                    [
                      { key: 'logoLightUrl', label: '公司 LOGO（浅色）', spec: '推荐尺寸 72 × 80，≤500KB' },
                      { key: 'logoDarkUrl', label: '公司 LOGO（深色）', spec: '推荐尺寸 72 × 80，≤500KB' },
                      { key: 'loginLogoUrl', label: '登录页 LOGO', spec: '推荐尺寸 96 × 96，≤500KB' }
                    ] as const
                  ).map((item) => (
                    <Col xs={24} sm={8} key={item.key}>
                      <Form.Item label={item.label} extra={item.spec}>
                        <Space direction="vertical" size={8} style={{ width: '100%' }}>
                          <div
                            style={{
                              height: 88,
                              borderRadius: 8,
                              border: '1px dashed var(--crm-border)',
                              background: config[item.key]
                                ? item.key === 'logoDarkUrl'
                                  ? '#141414'
                                  : '#fafafa'
                                : 'var(--crm-surface-subtle)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden'
                            }}
                          >
                            {config[item.key] ? (
                              <img
                                src={config[item.key]}
                                alt={item.label}
                                style={{ maxHeight: 72, maxWidth: '90%', objectFit: 'contain' }}
                              />
                            ) : (
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                未上传
                              </Text>
                            )}
                          </div>
                          <Space>
                            <Upload showUploadList={false} customRequest={handleUploadLogo(item.key)}>
                              <Button size="small" icon={<UploadOutlined />} loading={uploadingKey === item.key}>
                                上传图片
                              </Button>
                            </Upload>
                            {config[item.key] ? (
                              <Button size="small" type="link" danger onClick={() => setConfig((prev) => ({ ...prev, [item.key]: '' }))}>
                                清除
                              </Button>
                            ) : null}
                          </Space>
                          <Input
                            size="small"
                            value={config[item.key]}
                            onChange={(e) => setConfig((prev) => ({ ...prev, [item.key]: e.target.value }))}
                            placeholder="或直接填写图片 URL"
                          />
                        </Space>
                      </Form.Item>
                    </Col>
                  ))}
                </Row>

                <Divider orientation="left">浅色模式主题色（:root）</Divider>
                <Row gutter={12}>
                  {COLOR_FIELDS.map((field) => {
                    const value = config.lightTheme[field.key]
                    return (
                      <Col xs={12} sm={6} key={`light-${field.key}`}>
                        <Form.Item label={field.label} extra={field.cssVar} validateStatus={isValidHexColor(value) ? undefined : 'error'}>
                          <Space.Compact style={{ width: '100%' }}>
                            <input
                              type="color"
                              value={isValidHexColor(value) ? value : '#1677ff'}
                              onChange={(e) => updateThemeToken('lightTheme', field.key, e.target.value)}
                              style={{
                                width: 36,
                                height: 32,
                                border: '1px solid var(--crm-border)',
                                borderRadius: '6px 0 0 6px',
                                padding: 2
                              }}
                            />
                            <Input value={value} onChange={(e) => updateThemeToken('lightTheme', field.key, e.target.value)} />
                          </Space.Compact>
                        </Form.Item>
                      </Col>
                    )
                  })}
                </Row>

                <Divider orientation="left">深色模式主题色（html.dark）</Divider>
                <Row gutter={12}>
                  {COLOR_FIELDS.map((field) => {
                    const value = config.darkTheme[field.key]
                    return (
                      <Col xs={12} sm={6} key={`dark-${field.key}`}>
                        <Form.Item label={field.label} extra={field.cssVar} validateStatus={isValidHexColor(value) ? undefined : 'error'}>
                          <Space.Compact style={{ width: '100%' }}>
                            <input
                              type="color"
                              value={isValidHexColor(value) ? value : '#1668dc'}
                              onChange={(e) => updateThemeToken('darkTheme', field.key, e.target.value)}
                              style={{
                                width: 36,
                                height: 32,
                                border: '1px solid var(--crm-border)',
                                borderRadius: '6px 0 0 6px',
                                padding: 2
                              }}
                            />
                            <Input value={value} onChange={(e) => updateThemeToken('darkTheme', field.key, e.target.value)} />
                          </Space.Compact>
                        </Form.Item>
                      </Col>
                    )
                  })}
                </Row>

                <Divider orientation="left">客服台品牌联动（im-manager /desk/brand）</Divider>
                <Row gutter={16} align="middle">
                  <Col xs={24} sm={12}>
                    <Form.Item label="品牌标识（brand）" style={{ marginBottom: 0 }}>
                      <Input
                        value={config.imBrandCode || ''}
                        onChange={(e) => setConfig((prev) => ({ ...prev, imBrandCode: e.target.value }))}
                        placeholder="default"
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item label="AI 客服接入开关" style={{ marginBottom: 0 }}>
                      <Space>
                        <Switch
                          checked={Boolean(config.imAiEnabled)}
                          onChange={(checked) => setConfig((prev) => ({ ...prev, imAiEnabled: checked }))}
                        />
                        {imDeskPending ? <Tag color="default">im-manager 未在线</Tag> : null}
                      </Space>
                    </Form.Item>
                  </Col>
                </Row>
              </Form>
            </Card>
          </Col>

          <Col xs={24} lg={10}>
            <Card
              title="实时品牌预览"
              extra={
                <Radio.Group
                  size="small"
                  value={previewMode}
                  onChange={(e) => setPreviewMode(e.target.value as 'light' | 'dark')}
                  optionType="button"
                >
                  <Radio.Button value="light">浅色</Radio.Button>
                  <Radio.Button value="dark">深色</Radio.Button>
                </Radio.Group>
              }
            >
              <div
                style={{
                  borderRadius: 10,
                  overflow: 'hidden',
                  border: '1px solid #d9d9d9',
                  background: previewMode === 'light' ? '#ffffff' : '#141414',
                  color: previewMode === 'light' ? '#1f1f1f' : '#f0f0f0'
                }}
              >
                <div
                  style={{
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    borderBottom: `1px solid ${previewMode === 'light' ? '#f0f0f0' : '#303030'}`
                  }}
                >
                  {activeLogo ? (
                    <img src={activeLogo} alt="logo" style={{ width: 28, height: 32, objectFit: 'contain' }} />
                  ) : (
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 6,
                        background: activeTheme.brandPrimary,
                        color: previewLabelColor(activeTheme.brandPrimary),
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700
                      }}
                    >
                      {(config.systemTitle || 'V').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <Title level={5} style={{ margin: 0, color: previewMode === 'light' ? '#1f1f1f' : '#ffffff' }}>
                    {config.systemTitle || DEFAULT_BRAND_SETTINGS.systemTitle}
                  </Title>
                </div>

                <div style={{ padding: 16 }}>
                  <div style={{ marginBottom: 12, color: activeTheme.textBrand, fontWeight: 600 }}>
                    欢迎使用 {config.systemTitle || DEFAULT_BRAND_SETTINGS.systemTitle}
                  </div>
                  <Space wrap>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '6px 14px',
                        borderRadius: 6,
                        background: activeTheme.brandPrimary,
                        color: previewLabelColor(activeTheme.brandPrimary),
                        fontSize: 13
                      }}
                    >
                      主按钮 Primary
                    </span>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '6px 14px',
                        borderRadius: 6,
                        background: activeTheme.brandHover,
                        color: previewLabelColor(activeTheme.brandHover),
                        fontSize: 13
                      }}
                    >
                      悬浮 Hover
                    </span>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '6px 14px',
                        borderRadius: 6,
                        background: activeTheme.brandPress,
                        color: previewLabelColor(activeTheme.brandPress),
                        fontSize: 13
                      }}
                    >
                      按压 Press
                    </span>
                  </Space>

                  <Divider style={{ margin: '14px 0', borderColor: previewMode === 'light' ? '#f0f0f0' : '#303030' }} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 8,
                        border: '1px solid #d9d9d9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: previewMode === 'light' ? '#fafafa' : '#1f1f1f'
                      }}
                    >
                      {config.loginLogoUrl ? (
                        <img src={config.loginLogoUrl} alt="login-logo" style={{ maxWidth: 40, maxHeight: 40 }} />
                      ) : (
                        <span style={{ fontSize: 11 }}>96×96</span>
                      )}
                    </div>
                    <div>
                      <div style={{ fontWeight: 500 }}>登录页 LOGO 预览</div>
                      <div style={{ fontSize: 12, opacity: 0.7 }}>
                        浏览器标题：{config.systemTitle || DEFAULT_BRAND_SETTINGS.systemTitle}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <Divider orientation="left" style={{ marginTop: 16 }}>
                CSS 主题变量输出
              </Divider>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 6,
                  background: 'var(--crm-surface-subtle)',
                  border: '1px solid var(--crm-border)',
                  fontSize: 12,
                  overflowX: 'auto'
                }}
              >
                {generatedCss}
              </pre>
            </Card>
          </Col>
        </Row>
      </Space>
    </PageContainer>
  )
}
