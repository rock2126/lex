import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  GlobalOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  TranslationOutlined,
  UploadOutlined
} from '@ant-design/icons'
import type { UploadProps } from 'antd'
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  Divider,
  Input,
  InputNumber,
  message,
  Modal,
  Radio,
  Row,
  Space,
  Tabs,
  Tag,
  Typography,
  Upload
} from 'antd'
import React, { useCallback, useEffect, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { fileUpload } from '@/services/api/common'
import { getPropSiteConfig, machineTranslatePropSection, publishPropSiteConfig, savePropSiteSection } from '@/services/api/propConfig'

import {
  createEmptyPropSiteDocument,
  extractTranslatableSectionFields,
  moveArrayItem,
  PROP_LANGUAGES,
  PROP_SECTION_LIMITS,
  type PropAccountCompareItem,
  type PropAdvantageItem,
  type PropBannerButton,
  type PropChallengeStepItem,
  type PropFaqItem,
  type PropFeatureItem,
  type PropLanguageCode,
  type PropReviewItem,
  type PropSectionKey,
  type PropSiteConfigDocument,
  type PropSiteLocalizedPayload,
  validatePropImageFile,
  validatePropSection,
  validatePropSiteLocalizedPayload
} from './model'

const { Text } = Typography

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

const PUBLISH_STATUS_LABEL: Record<PropSiteConfigDocument['publishStatus'], { label: string; color: string }> = {
  DRAFT: { label: '草稿', color: 'default' },
  MODIFIED: { label: '有未发布修改', color: 'warning' },
  PUBLISHED: { label: '已发布', color: 'success' }
}

export default function PropOfficialWebsiteConfigPage() {
  const [loading, setLoading] = useState(false)
  const [pendingBackend, setPendingBackend] = useState(false)
  const [backendError, setBackendError] = useState<string | undefined>(undefined)

  const [doc, setDoc] = useState<PropSiteConfigDocument>(createEmptyPropSiteDocument)
  const [activeLang, setActiveLang] = useState<PropLanguageCode>('zh-CN')
  const [editingSections, setEditingSections] = useState<Partial<Record<PropSectionKey, boolean>>>({})
  const [savingSection, setSavingSection] = useState<PropSectionKey | null>(null)
  const [translatingSection, setTranslatingSection] = useState<PropSectionKey | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)

  const loadConfig = useCallback(async () => {
    setLoading(true)
    const res = await getPropSiteConfig()
    if (res.pendingBackend) {
      setPendingBackend(true)
      setBackendError(res.message)
    } else if (res.success && res.data) {
      setPendingBackend(false)
      setBackendError(undefined)
      const base = createEmptyPropSiteDocument()
      const mergedLocales = { ...base.locales }
      for (const lang of PROP_LANGUAGES) {
        if (res.data.locales?.[lang.code]) {
          mergedLocales[lang.code] = {
            ...base.locales[lang.code],
            ...res.data.locales[lang.code]
          }
        }
      }
      setDoc({
        ...base,
        ...res.data,
        locales: mergedLocales
      })
    } else {
      setPendingBackend(false)
      setBackendError(res.message || '加载 PROP 官网配置失败')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadConfig()
  }, [loadConfig])

  const currentLocale = doc.locales[activeLang]

  const updateCurrentSection = <K extends PropSectionKey>(
    section: K,
    updater: (prev: PropSiteLocalizedPayload[K]) => PropSiteLocalizedPayload[K]
  ) => {
    setDoc((prev) => ({
      ...prev,
      locales: {
        ...prev.locales,
        [activeLang]: {
          ...prev.locales[activeLang],
          [section]: updater(prev.locales[activeLang][section])
        }
      }
    }))
  }

  const handleUploadImage =
    (kind: 'banner' | 'icon' | 'avatar', onUploaded: (url: string) => void): NonNullable<UploadProps['customRequest']> =>
    async (options) => {
      const file = options.file as File
      const check = validatePropImageFile(file.name, file.size, kind)
      if (!check.valid) {
        message.error(check.message || '图片格式或大小不符合要求')
        options.onError?.(new Error(check.message || 'Invalid image'))
        return
      }
      try {
        const formData = new FormData()
        formData.append('file', file)
        const res = await fileUpload(formData)
        if (!res?.success || !res?.data?.link) {
          const errMsg = res?.msg || res?.message || '上传图片失败'
          message.error(errMsg)
          options.onError?.(new Error(errMsg))
          return
        }
        onUploaded(res.data.link)
        message.success('图片上传成功')
        options.onSuccess?.(res.data)
      } catch (error) {
        message.error('图片上传异常')
        options.onError?.(error as Error)
      }
    }

  const handleSaveSection = async (section: PropSectionKey) => {
    const data = currentLocale[section]
    const validation = validatePropSection(section, data)
    if (!validation.valid) {
      message.error(validation.errors[0] || '该模块存在未通过校验的字段')
      return
    }
    setSavingSection(section)
    const res = await savePropSiteSection({
      language: activeLang,
      section,
      data
    })
    setSavingSection(null)
    if (!res.success) {
      message.error(res.message || '保存模块配置失败')
      return
    }
    setEditingSections((prev) => ({ ...prev, [section]: false }))
    setDoc((prev) => ({ ...prev, publishStatus: 'MODIFIED' }))
    message.success('模块配置已保存')
  }

  const handleMachineTranslate = async (section: PropSectionKey) => {
    const targetLanguages = PROP_LANGUAGES.map((l) => l.code).filter((code) => code !== activeLang)
    const fields = extractTranslatableSectionFields(section, currentLocale[section])
    setTranslatingSection(section)
    const res = await machineTranslatePropSection({
      sourceLanguage: activeLang,
      targetLanguages,
      section,
      fields
    })
    setTranslatingSection(null)
    if (!res.success) {
      message.error(res.message || '机翻至其他语言失败')
      return
    }
    if (res.data?.translated) {
      setDoc((prev) => {
        const nextLocales = { ...prev.locales }
        for (const targetLang of targetLanguages) {
          const translatedPatch = res.data?.translated?.[targetLang]
          if (translatedPatch && typeof translatedPatch === 'object') {
            nextLocales[targetLang] = {
              ...nextLocales[targetLang],
              [section]: {
                ...nextLocales[targetLang][section],
                ...translatedPatch
              }
            }
          }
        }
        return { ...prev, locales: nextLocales, publishStatus: 'MODIFIED' }
      })
    }
    message.success('已完成其他语言机翻填充（Banner 图片与轮播参数不参与机翻）')
  }

  const handlePublish = () => {
    const check = validatePropSiteLocalizedPayload(currentLocale)
    if (!check.valid) {
      message.error(`当前语言仍有未完善项：${check.errors[0]}`)
      return
    }
    Modal.confirm({
      title: '确认发布 PROP 官网配置？',
      content: '发布后所有已保存的多语言配置将同步至 PROP 官网前台生效。',
      okText: '确认发布',
      cancelText: '取消',
      onOk: async () => {
        setPublishing(true)
        const res = await publishPropSiteConfig()
        setPublishing(false)
        if (!res.success) {
          message.error(res.message || '发布官网配置失败')
          return
        }
        setDoc((prev) => ({
          ...prev,
          publishStatus: 'PUBLISHED',
          publishedAt: res.data?.publishedAt || prev.publishedAt,
          version: res.data?.version || prev.version
        }))
        message.success('PROP 官网配置已发布')
      }
    })
  }

  const renderSectionExtra = (section: PropSectionKey) => {
    const isEditing = Boolean(editingSections[section])
    return (
      <Space size={8} onClick={(e) => e.stopPropagation()}>
        <Button
          size="small"
          icon={<TranslationOutlined />}
          loading={translatingSection === section}
          onClick={() => handleMachineTranslate(section)}
        >
          机翻至其他语言
        </Button>
        {isEditing ? (
          <>
            <Button size="small" onClick={() => setEditingSections((prev) => ({ ...prev, [section]: false }))}>
              取消
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<SaveOutlined />}
              loading={savingSection === section}
              onClick={() => handleSaveSection(section)}
            >
              保存
            </Button>
          </>
        ) : (
          <Button size="small" icon={<EditOutlined />} onClick={() => setEditingSections((prev) => ({ ...prev, [section]: true }))}>
            编辑
          </Button>
        )}
      </Space>
    )
  }

  const statusMeta = PUBLISH_STATUS_LABEL[doc.publishStatus]

  return (
    <PageContainer pageBgColorMode="gray">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {pendingBackend ? (
          <Alert
            type="warning"
            showIcon
            message="PROP 官网配置后端接口待接入（Wave-3 `/api/blade-resource/prop-site-config/*` 返回 404）"
            description="已完成 7 个可折叠模块（TDK、顶部 Banner、挑战步骤、挑战优势、账户资金对比、用户评价、常见问题）、默认只读按模块编辑/保存、多语言切换与机翻钩子及发布/预览能力；写操作保持失败关闭。"
          />
        ) : backendError ? (
          <Alert type="error" showIcon message={backendError} />
        ) : null}

        <Card
          loading={loading}
          title={
            <Space>
              <GlobalOutlined />
              <span>PROP 官网配置</span>
              <Tag color={statusMeta.color}>{statusMeta.label}</Tag>
              {doc.publishedAt ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  最近发布：{doc.publishedAt}
                </Text>
              ) : null}
            </Space>
          }
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={loadConfig} loading={loading}>
                刷新
              </Button>
              <Button icon={<EyeOutlined />} onClick={() => setPreviewOpen(true)}>
                预览当前语言
              </Button>
              <Button type="primary" icon={<CheckCircleOutlined />} loading={publishing} onClick={handlePublish}>
                发布上线
              </Button>
            </Space>
          }
        >
          <Tabs
            activeKey={activeLang}
            onChange={(key) => setActiveLang(key as PropLanguageCode)}
            items={PROP_LANGUAGES.map((lang) => ({
              key: lang.code,
              label: `${lang.shortLabel} · ${lang.label}`
            }))}
          />

          <Collapse
            defaultActiveKey={['tdk', 'banner']}
            items={[
              {
                key: 'tdk',
                label: '1. 全局配置（TDK）',
                extra: renderSectionExtra('tdk'),
                children: (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <div>
                      <Text>页面 Title（同步写入 title 与 og:title，选填）</Text>
                      <Input
                        disabled={!editingSections.tdk}
                        value={currentLocale.tdk.title}
                        onChange={(e) => updateCurrentSection('tdk', (prev) => ({ ...prev, title: e.target.value }))}
                        placeholder="请输入页面标题"
                      />
                    </div>
                    <div>
                      <Text>页面 Description（同步写入 description 与 og:description，选填）</Text>
                      <Input.TextArea
                        rows={3}
                        disabled={!editingSections.tdk}
                        value={currentLocale.tdk.description}
                        onChange={(e) => updateCurrentSection('tdk', (prev) => ({ ...prev, description: e.target.value }))}
                        placeholder="请输入页面 SEO 描述"
                      />
                    </div>
                  </Space>
                )
              },
              {
                key: 'banner',
                label: `2. 顶部 Banner（图片 ${currentLocale.banner.images.length}/${PROP_SECTION_LIMITS.bannerImagesMax} · 按钮 ${currentLocale.banner.buttons.length}/${PROP_SECTION_LIMITS.bannerButtonsMax}）`,
                extra: renderSectionExtra('banner'),
                children: (
                  <Space direction="vertical" size={14} style={{ width: '100%' }}>
                    <div>
                      <Space style={{ marginBottom: 8 }}>
                        <Text strong>Banner 图片*（1–5 张，jpg/jpeg/png，单张 &lt;500 KB，不参与机翻）</Text>
                        <Upload
                          showUploadList={false}
                          disabled={!editingSections.banner || currentLocale.banner.images.length >= PROP_SECTION_LIMITS.bannerImagesMax}
                          customRequest={handleUploadImage('banner', (url) =>
                            updateCurrentSection('banner', (prev) => ({
                              ...prev,
                              images: [...prev.images, url].slice(0, PROP_SECTION_LIMITS.bannerImagesMax)
                            }))
                          )}
                        >
                          <Button
                            size="small"
                            icon={<UploadOutlined />}
                            disabled={!editingSections.banner || currentLocale.banner.images.length >= PROP_SECTION_LIMITS.bannerImagesMax}
                          >
                            上传 Banner 图
                          </Button>
                        </Upload>
                      </Space>

                      <Space direction="vertical" size={8} style={{ width: '100%' }}>
                        {currentLocale.banner.images.map((url, idx) => (
                          <div
                            key={`${url}-${idx}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: 8,
                              border: '1px solid #f0f0f0',
                              borderRadius: 6
                            }}
                          >
                            <img
                              src={url}
                              alt={`banner-${idx + 1}`}
                              style={{ width: 80, height: 40, objectFit: 'cover', borderRadius: 4 }}
                            />
                            <Input
                              size="small"
                              disabled={!editingSections.banner}
                              value={url}
                              onChange={(e) =>
                                updateCurrentSection('banner', (prev) => ({
                                  ...prev,
                                  images: prev.images.map((item, i) => (i === idx ? e.target.value : item))
                                }))
                              }
                            />
                            <Button
                              size="small"
                              icon={<ArrowUpOutlined />}
                              disabled={!editingSections.banner || idx === 0}
                              onClick={() =>
                                updateCurrentSection('banner', (prev) => ({
                                  ...prev,
                                  images: moveArrayItem(prev.images, idx, 'up')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              icon={<ArrowDownOutlined />}
                              disabled={!editingSections.banner || idx === currentLocale.banner.images.length - 1}
                              onClick={() =>
                                updateCurrentSection('banner', (prev) => ({
                                  ...prev,
                                  images: moveArrayItem(prev.images, idx, 'down')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              disabled={!editingSections.banner}
                              onClick={() =>
                                updateCurrentSection('banner', (prev) => ({
                                  ...prev,
                                  images: prev.images.filter((_, i) => i !== idx)
                                }))
                              }
                            />
                          </div>
                        ))}
                      </Space>
                    </div>

                    <Space align="center" wrap>
                      <Text strong>轮播设置（不参与机翻）：</Text>
                      <Radio.Group
                        disabled={!editingSections.banner}
                        value={currentLocale.banner.autoPlay}
                        onChange={(e) => updateCurrentSection('banner', (prev) => ({ ...prev, autoPlay: Boolean(e.target.value) }))}
                      >
                        <Radio value={false}>不自动轮播</Radio>
                        <Radio value={true}>自动轮播</Radio>
                      </Radio.Group>
                      {currentLocale.banner.autoPlay ? (
                        <Space>
                          <Text>间隔（秒）：</Text>
                          <InputNumber
                            disabled={!editingSections.banner}
                            min={PROP_SECTION_LIMITS.bannerIntervalMin}
                            max={PROP_SECTION_LIMITS.bannerIntervalMax}
                            precision={0}
                            value={currentLocale.banner.intervalSeconds}
                            onChange={(val) =>
                              updateCurrentSection('banner', (prev) => ({
                                ...prev,
                                intervalSeconds: typeof val === 'number' ? val : 5
                              }))
                            }
                          />
                        </Space>
                      ) : null}
                    </Space>

                    <Divider style={{ margin: '8px 0' }} />
                    <div>
                      <Space style={{ marginBottom: 8 }}>
                        <Text strong>Banner 按钮（0–2 个，可机翻）</Text>
                        <Button
                          size="small"
                          icon={<PlusOutlined />}
                          disabled={!editingSections.banner}
                          onClick={() => {
                            if (currentLocale.banner.buttons.length >= PROP_SECTION_LIMITS.bannerButtonsMax) {
                              message.warning('最多可添加 2 个按钮')
                              return
                            }
                            const nextBtn: PropBannerButton = { id: makeId('btn'), label: '', url: '' }
                            updateCurrentSection('banner', (prev) => ({
                              ...prev,
                              buttons: [...prev.buttons, nextBtn]
                            }))
                          }}
                        >
                          新增按钮
                        </Button>
                      </Space>
                      <Space direction="vertical" size={8} style={{ width: '100%' }}>
                        {currentLocale.banner.buttons.map((btn, idx) => (
                          <Row gutter={8} key={btn.id} align="middle">
                            <Col span={8}>
                              <Input
                                disabled={!editingSections.banner}
                                maxLength={PROP_SECTION_LIMITS.bannerButtonLabelMax}
                                placeholder="按钮名称*（≤30字）"
                                value={btn.label}
                                onChange={(e) =>
                                  updateCurrentSection('banner', (prev) => ({
                                    ...prev,
                                    buttons: prev.buttons.map((b, i) => (i === idx ? { ...b, label: e.target.value } : b))
                                  }))
                                }
                              />
                            </Col>
                            <Col span={13}>
                              <Input
                                disabled={!editingSections.banner}
                                placeholder="跳转链接*"
                                value={btn.url}
                                onChange={(e) =>
                                  updateCurrentSection('banner', (prev) => ({
                                    ...prev,
                                    buttons: prev.buttons.map((b, i) => (i === idx ? { ...b, url: e.target.value } : b))
                                  }))
                                }
                              />
                            </Col>
                            <Col span={3}>
                              <Button
                                danger
                                icon={<DeleteOutlined />}
                                disabled={!editingSections.banner}
                                onClick={() =>
                                  updateCurrentSection('banner', (prev) => ({
                                    ...prev,
                                    buttons: prev.buttons.filter((_, i) => i !== idx)
                                  }))
                                }
                              />
                            </Col>
                          </Row>
                        ))}
                      </Space>
                    </div>
                  </Space>
                )
              },
              {
                key: 'steps',
                label: `3. 挑战步骤（${currentLocale.steps.items.length}/${PROP_SECTION_LIMITS.stepsMax}）`,
                extra: renderSectionExtra('steps'),
                children: (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Row gutter={12}>
                      <Col span={10}>
                        <Input
                          disabled={!editingSections.steps}
                          maxLength={PROP_SECTION_LIMITS.stepsNameMax}
                          placeholder="模块名称*（≤100字）"
                          value={currentLocale.steps.name}
                          onChange={(e) => updateCurrentSection('steps', (prev) => ({ ...prev, name: e.target.value }))}
                        />
                      </Col>
                      <Col span={14}>
                        <Input
                          disabled={!editingSections.steps}
                          maxLength={PROP_SECTION_LIMITS.stepsDescMax}
                          placeholder="模块描述*（≤200字）"
                          value={currentLocale.steps.description}
                          onChange={(e) => updateCurrentSection('steps', (prev) => ({ ...prev, description: e.target.value }))}
                        />
                      </Col>
                    </Row>
                    <Button
                      size="small"
                      icon={<PlusOutlined />}
                      disabled={!editingSections.steps || currentLocale.steps.items.length >= PROP_SECTION_LIMITS.stepsMax}
                      onClick={() => {
                        const nextStep: PropChallengeStepItem = { id: makeId('step'), title: '', description: '' }
                        updateCurrentSection('steps', (prev) => ({ ...prev, items: [...prev.items, nextStep] }))
                      }}
                    >
                      新增步骤
                    </Button>
                    {currentLocale.steps.items.map((step, idx) => (
                      <Row gutter={8} key={step.id} align="middle">
                        <Col span={7}>
                          <Input
                            disabled={!editingSections.steps}
                            maxLength={PROP_SECTION_LIMITS.stepsNameMax}
                            placeholder={`步骤 #${idx + 1} 名称*`}
                            value={step.title}
                            onChange={(e) =>
                              updateCurrentSection('steps', (prev) => ({
                                ...prev,
                                items: prev.items.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s))
                              }))
                            }
                          />
                        </Col>
                        <Col span={12}>
                          <Input
                            disabled={!editingSections.steps}
                            maxLength={PROP_SECTION_LIMITS.stepsDescMax}
                            placeholder={`步骤 #${idx + 1} 描述*`}
                            value={step.description}
                            onChange={(e) =>
                              updateCurrentSection('steps', (prev) => ({
                                ...prev,
                                items: prev.items.map((s, i) => (i === idx ? { ...s, description: e.target.value } : s))
                              }))
                            }
                          />
                        </Col>
                        <Col span={5}>
                          <Space size={4}>
                            <Button
                              size="small"
                              icon={<ArrowUpOutlined />}
                              disabled={!editingSections.steps || idx === 0}
                              onClick={() =>
                                updateCurrentSection('steps', (prev) => ({
                                  ...prev,
                                  items: moveArrayItem(prev.items, idx, 'up')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              icon={<ArrowDownOutlined />}
                              disabled={!editingSections.steps || idx === currentLocale.steps.items.length - 1}
                              onClick={() =>
                                updateCurrentSection('steps', (prev) => ({
                                  ...prev,
                                  items: moveArrayItem(prev.items, idx, 'down')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              disabled={!editingSections.steps}
                              onClick={() =>
                                updateCurrentSection('steps', (prev) => ({
                                  ...prev,
                                  items: prev.items.filter((_, i) => i !== idx)
                                }))
                              }
                            />
                          </Space>
                        </Col>
                      </Row>
                    ))}
                  </Space>
                )
              },
              {
                key: 'advantages',
                label: `4. 挑战优势（特点 ${currentLocale.advantages.features.length}/${PROP_SECTION_LIMITS.featuresMax} · 优势 ${currentLocale.advantages.items.length}）`,
                extra: renderSectionExtra('advantages'),
                children: (
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Row gutter={12}>
                      <Col span={10}>
                        <Input
                          disabled={!editingSections.advantages}
                          maxLength={PROP_SECTION_LIMITS.advantagesNameMax}
                          placeholder="模块名称*（≤100字）"
                          value={currentLocale.advantages.name}
                          onChange={(e) => updateCurrentSection('advantages', (prev) => ({ ...prev, name: e.target.value }))}
                        />
                      </Col>
                      <Col span={14}>
                        <Input
                          disabled={!editingSections.advantages}
                          maxLength={PROP_SECTION_LIMITS.advantagesDescMax}
                          placeholder="模块描述*（≤200字）"
                          value={currentLocale.advantages.description}
                          onChange={(e) => updateCurrentSection('advantages', (prev) => ({ ...prev, description: e.target.value }))}
                        />
                      </Col>
                    </Row>

                    <Space>
                      <Text strong>特点配置（最多 4 项）</Text>
                      <Button
                        size="small"
                        icon={<PlusOutlined />}
                        disabled={
                          !editingSections.advantages || currentLocale.advantages.features.length >= PROP_SECTION_LIMITS.featuresMax
                        }
                        onClick={() => {
                          const feat: PropFeatureItem = { id: makeId('feat'), name: '' }
                          updateCurrentSection('advantages', (prev) => ({
                            ...prev,
                            features: [...prev.features, feat]
                          }))
                        }}
                      >
                        新增特点
                      </Button>
                    </Space>
                    <Row gutter={[8, 8]}>
                      {currentLocale.advantages.features.map((feat, idx) => (
                        <Col span={12} key={feat.id}>
                          <Space.Compact style={{ width: '100%' }}>
                            <Input
                              disabled={!editingSections.advantages}
                              maxLength={PROP_SECTION_LIMITS.advantagesNameMax}
                              placeholder={`特点 #${idx + 1} 名称*`}
                              value={feat.name}
                              onChange={(e) =>
                                updateCurrentSection('advantages', (prev) => ({
                                  ...prev,
                                  features: prev.features.map((f, i) => (i === idx ? { ...f, name: e.target.value } : f))
                                }))
                              }
                            />
                            <Button
                              danger
                              icon={<DeleteOutlined />}
                              disabled={!editingSections.advantages}
                              onClick={() =>
                                updateCurrentSection('advantages', (prev) => ({
                                  ...prev,
                                  features: prev.features.filter((_, i) => i !== idx)
                                }))
                              }
                            />
                          </Space.Compact>
                        </Col>
                      ))}
                    </Row>

                    <Divider style={{ margin: '8px 0' }} />
                    <Space>
                      <Text strong>优势配置（图标 jpg/jpeg/png，≤100 KB）</Text>
                      <Button
                        size="small"
                        icon={<PlusOutlined />}
                        disabled={!editingSections.advantages}
                        onClick={() => {
                          const item: PropAdvantageItem = { id: makeId('adv'), iconUrl: '', title: '', description: '' }
                          updateCurrentSection('advantages', (prev) => ({ ...prev, items: [...prev.items, item] }))
                        }}
                      >
                        新增优势
                      </Button>
                    </Space>
                    {currentLocale.advantages.items.map((item, idx) => (
                      <Row gutter={8} key={item.id} align="middle">
                        <Col span={5}>
                          <Space size={4}>
                            <Upload
                              showUploadList={false}
                              disabled={!editingSections.advantages}
                              customRequest={handleUploadImage('icon', (url) =>
                                updateCurrentSection('advantages', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((a, i) => (i === idx ? { ...a, iconUrl: url } : a))
                                }))
                              )}
                            >
                              <Button size="small" icon={<UploadOutlined />} disabled={!editingSections.advantages}>
                                图标
                              </Button>
                            </Upload>
                            <Input
                              size="small"
                              disabled={!editingSections.advantages}
                              placeholder="图标 URL*"
                              value={item.iconUrl}
                              onChange={(e) =>
                                updateCurrentSection('advantages', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((a, i) => (i === idx ? { ...a, iconUrl: e.target.value } : a))
                                }))
                              }
                            />
                          </Space>
                        </Col>
                        <Col span={6}>
                          <Input
                            disabled={!editingSections.advantages}
                            maxLength={PROP_SECTION_LIMITS.advantagesNameMax}
                            placeholder="优势名称*"
                            value={item.title}
                            onChange={(e) =>
                              updateCurrentSection('advantages', (prev) => ({
                                ...prev,
                                items: prev.items.map((a, i) => (i === idx ? { ...a, title: e.target.value } : a))
                              }))
                            }
                          />
                        </Col>
                        <Col span={11}>
                          <Input
                            disabled={!editingSections.advantages}
                            maxLength={PROP_SECTION_LIMITS.advantagesDescMax}
                            placeholder="优势描述*"
                            value={item.description}
                            onChange={(e) =>
                              updateCurrentSection('advantages', (prev) => ({
                                ...prev,
                                items: prev.items.map((a, i) => (i === idx ? { ...a, description: e.target.value } : a))
                              }))
                            }
                          />
                        </Col>
                        <Col span={2}>
                          <Button
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            disabled={!editingSections.advantages}
                            onClick={() =>
                              updateCurrentSection('advantages', (prev) => ({
                                ...prev,
                                items: prev.items.filter((_, i) => i !== idx)
                              }))
                            }
                          />
                        </Col>
                      </Row>
                    ))}
                  </Space>
                )
              },
              {
                key: 'accountCompare',
                label: `5. 账户资金对比（${currentLocale.accountCompare.items.length}/${PROP_SECTION_LIMITS.accountCompareMax}）`,
                extra: renderSectionExtra('accountCompare'),
                children: (
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    <Button
                      size="small"
                      icon={<PlusOutlined />}
                      disabled={
                        !editingSections.accountCompare ||
                        currentLocale.accountCompare.items.length >= PROP_SECTION_LIMITS.accountCompareMax
                      }
                      onClick={() => {
                        const next: PropAccountCompareItem = {
                          id: makeId('cmp'),
                          accountFundsUsd: '',
                          supportedPlans: '',
                          maxLoss: '',
                          dailyMaxLoss: '',
                          profitSplit: '',
                          feeUsd: ''
                        }
                        updateCurrentSection('accountCompare', (prev) => ({
                          ...prev,
                          items: [...prev.items, next]
                        }))
                      }}
                    >
                      新增对比方案（1–7 项）
                    </Button>
                    {currentLocale.accountCompare.items.map((item, idx) => (
                      <Card
                        size="small"
                        key={item.id}
                        title={`方案 #${idx + 1}`}
                        extra={
                          <Space size={4}>
                            <Button
                              size="small"
                              icon={<ArrowUpOutlined />}
                              disabled={!editingSections.accountCompare || idx === 0}
                              onClick={() =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: moveArrayItem(prev.items, idx, 'up')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              icon={<ArrowDownOutlined />}
                              disabled={!editingSections.accountCompare || idx === currentLocale.accountCompare.items.length - 1}
                              onClick={() =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: moveArrayItem(prev.items, idx, 'down')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              disabled={!editingSections.accountCompare}
                              onClick={() =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: prev.items.filter((_, i) => i !== idx)
                                }))
                              }
                            />
                          </Space>
                        }
                      >
                        <Row gutter={[8, 8]}>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.accountCompare}
                              maxLength={PROP_SECTION_LIMITS.accountAmountMaxLen}
                              addonBefore="账户资金 USD*"
                              value={item.accountFundsUsd}
                              onChange={(e) =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((c, i) => (i === idx ? { ...c, accountFundsUsd: e.target.value } : c))
                                }))
                              }
                            />
                          </Col>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.accountCompare}
                              maxLength={PROP_SECTION_LIMITS.accountTextMaxLen}
                              addonBefore="支持方案*"
                              value={item.supportedPlans}
                              onChange={(e) =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((c, i) => (i === idx ? { ...c, supportedPlans: e.target.value } : c))
                                }))
                              }
                            />
                          </Col>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.accountCompare}
                              maxLength={PROP_SECTION_LIMITS.accountAmountMaxLen}
                              addonBefore="费用 USD*"
                              value={item.feeUsd}
                              onChange={(e) =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((c, i) => (i === idx ? { ...c, feeUsd: e.target.value } : c))
                                }))
                              }
                            />
                          </Col>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.accountCompare}
                              maxLength={PROP_SECTION_LIMITS.accountTextMaxLen}
                              addonBefore="最大亏损*"
                              value={item.maxLoss}
                              onChange={(e) =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((c, i) => (i === idx ? { ...c, maxLoss: e.target.value } : c))
                                }))
                              }
                            />
                          </Col>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.accountCompare}
                              maxLength={PROP_SECTION_LIMITS.accountTextMaxLen}
                              addonBefore="每日最大亏损*"
                              value={item.dailyMaxLoss}
                              onChange={(e) =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((c, i) => (i === idx ? { ...c, dailyMaxLoss: e.target.value } : c))
                                }))
                              }
                            />
                          </Col>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.accountCompare}
                              maxLength={PROP_SECTION_LIMITS.accountTextMaxLen}
                              addonBefore="分成比例*"
                              value={item.profitSplit}
                              onChange={(e) =>
                                updateCurrentSection('accountCompare', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((c, i) => (i === idx ? { ...c, profitSplit: e.target.value } : c))
                                }))
                              }
                            />
                          </Col>
                        </Row>
                      </Card>
                    ))}
                  </Space>
                )
              },
              {
                key: 'reviews',
                label: `6. 用户评价（${currentLocale.reviews.items.length}/${PROP_SECTION_LIMITS.reviewsMax}）`,
                extra: renderSectionExtra('reviews'),
                children: (
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    <Button
                      size="small"
                      icon={<PlusOutlined />}
                      disabled={!editingSections.reviews || currentLocale.reviews.items.length >= PROP_SECTION_LIMITS.reviewsMax}
                      onClick={() => {
                        const next: PropReviewItem = {
                          id: makeId('rev'),
                          avatarUrl: '',
                          reviewerName: '',
                          reviewerRole: '',
                          title: '',
                          description: ''
                        }
                        updateCurrentSection('reviews', (prev) => ({ ...prev, items: [...prev.items, next] }))
                      }}
                    >
                      新增评价（1–20 项）
                    </Button>
                    {currentLocale.reviews.items.map((rev, idx) => (
                      <Card
                        size="small"
                        key={rev.id}
                        title={`用户评价 #${idx + 1}`}
                        extra={
                          <Button
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            disabled={!editingSections.reviews}
                            onClick={() =>
                              updateCurrentSection('reviews', (prev) => ({
                                ...prev,
                                items: prev.items.filter((_, i) => i !== idx)
                              }))
                            }
                          />
                        }
                      >
                        <Row gutter={[8, 8]}>
                          <Col span={8}>
                            <Space size={4}>
                              <Upload
                                showUploadList={false}
                                disabled={!editingSections.reviews}
                                customRequest={handleUploadImage('avatar', (url) =>
                                  updateCurrentSection('reviews', (prev) => ({
                                    ...prev,
                                    items: prev.items.map((r, i) => (i === idx ? { ...r, avatarUrl: url } : r))
                                  }))
                                )}
                              >
                                <Button size="small" icon={<UploadOutlined />} disabled={!editingSections.reviews}>
                                  头像
                                </Button>
                              </Upload>
                              <Input
                                size="small"
                                disabled={!editingSections.reviews}
                                placeholder="头像 URL*（≤100KB）"
                                value={rev.avatarUrl}
                                onChange={(e) =>
                                  updateCurrentSection('reviews', (prev) => ({
                                    ...prev,
                                    items: prev.items.map((r, i) => (i === idx ? { ...r, avatarUrl: e.target.value } : r))
                                  }))
                                }
                              />
                            </Space>
                          </Col>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.reviews}
                              maxLength={PROP_SECTION_LIMITS.reviewerNameMax}
                              placeholder="评价人名称*（≤50字）"
                              value={rev.reviewerName}
                              onChange={(e) =>
                                updateCurrentSection('reviews', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((r, i) => (i === idx ? { ...r, reviewerName: e.target.value } : r))
                                }))
                              }
                            />
                          </Col>
                          <Col span={8}>
                            <Input
                              disabled={!editingSections.reviews}
                              maxLength={PROP_SECTION_LIMITS.reviewerRoleMax}
                              placeholder="评价人职位*（≤50字）"
                              value={rev.reviewerRole}
                              onChange={(e) =>
                                updateCurrentSection('reviews', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((r, i) => (i === idx ? { ...r, reviewerRole: e.target.value } : r))
                                }))
                              }
                            />
                          </Col>
                          <Col span={24}>
                            <Input
                              disabled={!editingSections.reviews}
                              maxLength={PROP_SECTION_LIMITS.reviewTitleMax}
                              placeholder="评价标题*（≤100字）"
                              value={rev.title}
                              onChange={(e) =>
                                updateCurrentSection('reviews', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r))
                                }))
                              }
                            />
                          </Col>
                          <Col span={24}>
                            <Input.TextArea
                              rows={2}
                              disabled={!editingSections.reviews}
                              maxLength={PROP_SECTION_LIMITS.reviewDescMax}
                              showCount
                              placeholder="评价描述*（≤800字）"
                              value={rev.description}
                              onChange={(e) =>
                                updateCurrentSection('reviews', (prev) => ({
                                  ...prev,
                                  items: prev.items.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                                }))
                              }
                            />
                          </Col>
                        </Row>
                      </Card>
                    ))}
                  </Space>
                )
              },
              {
                key: 'faq',
                label: `7. 常见问题 FAQ（${currentLocale.faq.items.length}/${PROP_SECTION_LIMITS.faqMax}）`,
                extra: renderSectionExtra('faq'),
                children: (
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    <Button
                      size="small"
                      icon={<PlusOutlined />}
                      disabled={!editingSections.faq || currentLocale.faq.items.length >= PROP_SECTION_LIMITS.faqMax}
                      onClick={() => {
                        const next: PropFaqItem = { id: makeId('faq'), question: '', answer: '' }
                        updateCurrentSection('faq', (prev) => ({ ...prev, items: [...prev.items, next] }))
                      }}
                    >
                      新增问题（1–30 项）
                    </Button>
                    {currentLocale.faq.items.map((item, idx) => (
                      <Card
                        size="small"
                        key={item.id}
                        title={`问题 #${idx + 1}`}
                        extra={
                          <Space size={4}>
                            <Button
                              size="small"
                              icon={<ArrowUpOutlined />}
                              disabled={!editingSections.faq || idx === 0}
                              onClick={() =>
                                updateCurrentSection('faq', (prev) => ({
                                  ...prev,
                                  items: moveArrayItem(prev.items, idx, 'up')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              icon={<ArrowDownOutlined />}
                              disabled={!editingSections.faq || idx === currentLocale.faq.items.length - 1}
                              onClick={() =>
                                updateCurrentSection('faq', (prev) => ({
                                  ...prev,
                                  items: moveArrayItem(prev.items, idx, 'down')
                                }))
                              }
                            />
                            <Button
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              disabled={!editingSections.faq}
                              onClick={() =>
                                updateCurrentSection('faq', (prev) => ({
                                  ...prev,
                                  items: prev.items.filter((_, i) => i !== idx)
                                }))
                              }
                            />
                          </Space>
                        }
                      >
                        <Space direction="vertical" size={8} style={{ width: '100%' }}>
                          <Input
                            disabled={!editingSections.faq}
                            maxLength={PROP_SECTION_LIMITS.faqQuestionMax}
                            placeholder="问题标题*（≤400字）"
                            value={item.question}
                            onChange={(e) =>
                              updateCurrentSection('faq', (prev) => ({
                                ...prev,
                                items: prev.items.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f))
                              }))
                            }
                          />
                          <Input.TextArea
                            rows={3}
                            disabled={!editingSections.faq}
                            maxLength={PROP_SECTION_LIMITS.faqAnswerMax}
                            showCount
                            placeholder="问题解答*（≤1000字）"
                            value={item.answer}
                            onChange={(e) =>
                              updateCurrentSection('faq', (prev) => ({
                                ...prev,
                                items: prev.items.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f))
                              }))
                            }
                          />
                        </Space>
                      </Card>
                    ))}
                  </Space>
                )
              }
            ]}
          />
        </Card>
      </Space>

      <Modal
        open={previewOpen}
        width={760}
        title={`PROP 官网配置预览（${PROP_LANGUAGES.find((l) => l.code === activeLang)?.label}）`}
        footer={
          <Button type="primary" onClick={() => setPreviewOpen(false)}>
            关闭预览
          </Button>
        }
        onCancel={() => setPreviewOpen(false)}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <div>
            <Text strong>TDK：</Text>
            <Text>{currentLocale.tdk.title || '（未设置 Title）'}</Text>
            {currentLocale.tdk.description ? <div style={{ color: '#8c8c8c', fontSize: 12 }}>{currentLocale.tdk.description}</div> : null}
          </div>
          <div>
            <Text strong>Banner：</Text>
            <Text>
              {currentLocale.banner.images.length} 张图片，
              {currentLocale.banner.autoPlay ? `自动轮播 ${currentLocale.banner.intervalSeconds}s` : '不自动轮播'}，
              {currentLocale.banner.buttons.length} 个按钮
            </Text>
          </div>
          <div>
            <Text strong>挑战步骤：</Text>
            <Text>
              {currentLocale.steps.name || '-'}（{currentLocale.steps.items.length} 步）
            </Text>
          </div>
          <div>
            <Text strong>挑战优势：</Text>
            <Text>
              {currentLocale.advantages.name || '-'}（{currentLocale.advantages.features.length} 特点 /{' '}
              {currentLocale.advantages.items.length} 优势）
            </Text>
          </div>
          <div>
            <Text strong>账户资金对比：</Text>
            <Text>{currentLocale.accountCompare.items.length} 套方案</Text>
          </div>
          <div>
            <Text strong>用户评价：</Text>
            <Text>{currentLocale.reviews.items.length} 条评价</Text>
          </div>
          <div>
            <Text strong>常见问题 FAQ：</Text>
            <Text>{currentLocale.faq.items.length} 条问答</Text>
          </div>
        </Space>
      </Modal>
    </PageContainer>
  )
}
