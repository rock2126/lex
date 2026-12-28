import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import { Alert, Button, Divider, Form, Input, message, Modal, Radio, Select, Space, Tabs, Typography } from 'antd'
import { useEffect, useState } from 'react'

import { getLngOptions } from '@/constants/enum'
import { getEmailHeaderFooterConfig, saveEmailHeaderFooterConfig } from '@/services/api/email/emailTemplate'

import {
  DEFAULT_EMAIL_HEADER_FOOTER,
  type EmailHeaderFooterConfig,
  SOCIAL_PLATFORMS,
  type SocialPlatform,
  validateEmailHeaderFooter
} from '../../comp/templateRules'

type Props = {
  open: boolean
  onClose: () => void
}

const APP_STORE_OPTIONS: { label: string; value: 'App Store' | 'Google Play' }[] = [
  { label: 'App Store', value: 'App Store' },
  { label: 'Google Play', value: 'Google Play' }
]

export default function HeaderFooterModal({ open, onClose }: Props) {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const [config, setConfig] = useState<EmailHeaderFooterConfig>(DEFAULT_EMAIL_HEADER_FOOTER)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeLang, setActiveLang] = useState('en-US')
  const [backendHint, setBackendHint] = useState(false)

  const languages = [...getLngOptions(), { label: isZh ? '越南语' : 'Vietnamese', value: 'vi-VN' }]

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    setBackendHint(false)
    getEmailHeaderFooterConfig()
      .then((res) => {
        if (!active) return
        if (res?.success && res.data) {
          setConfig({
            ...DEFAULT_EMAIL_HEADER_FOOTER,
            ...res.data,
            socials: (res.data.socials || DEFAULT_EMAIL_HEADER_FOOTER.socials).map((item) => ({
              platform: item.platform as SocialPlatform,
              url: item.url
            }))
          })
        } else {
          setBackendHint(true)
          setConfig(DEFAULT_EMAIL_HEADER_FOOTER)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [open])

  const moveItem = <T,>(items: T[], index: number, delta: number): T[] => {
    const nextIndex = index + delta
    if (nextIndex < 0 || nextIndex >= items.length) return items
    const copy = [...items]
    const [moved] = copy.splice(index, 1)
    copy.splice(nextIndex, 0, moved)
    return copy
  }

  const removeAppDownload = (index: number) => {
    Modal.confirm({
      title: isZh ? '确认删除该下载渠道？' : 'Remove this app download item?',
      onOk: () => {
        setConfig((prev) => ({
          ...prev,
          appDownloads: prev.appDownloads.filter((_, idx) => idx !== index)
        }))
      }
    })
  }

  const addAppDownload = () => {
    if (config.appDownloads.length >= 2) return
    const used = new Set(config.appDownloads.map((item) => item.store))
    const nextStore = used.has('App Store') ? 'Google Play' : 'App Store'
    setConfig((prev) => ({
      ...prev,
      appDownloads: [...prev.appDownloads, { id: `${nextStore}-${Date.now()}`, store: nextStore, url: '' }]
    }))
  }

  const removeSocial = (index: number) => {
    Modal.confirm({
      title: isZh ? '确认删除该社媒入口？' : 'Remove this social link?',
      onOk: () => {
        setConfig((prev) => ({
          ...prev,
          socials: prev.socials.filter((_, idx) => idx !== index)
        }))
      }
    })
  }

  const addSocial = () => {
    const used = new Set(config.socials.map((item) => item.platform))
    const next = SOCIAL_PLATFORMS.find((platform) => !used.has(platform))
    if (!next) return
    setConfig((prev) => ({
      ...prev,
      socials: [...prev.socials, { platform: next, url: '' }]
    }))
  }

  const handleSave = async () => {
    const validation = validateEmailHeaderFooter(config)
    if (!validation.valid) {
      message.error(
        isZh ? `请完善必填项：${validation.errors.join(', ')}` : `Please complete required fields: ${validation.errors.join(', ')}`
      )
      return
    }
    setSaving(true)
    try {
      const res = await saveEmailHeaderFooterConfig(config)
      if (!res?.success) {
        message.error(res?.message || (isZh ? '保存失败，请确认邮件头尾配置接口已就绪' : 'Save failed; header/footer API rejected'))
        return
      }
      message.success(intl.formatMessage({ id: 'common.saveSuccess' }))
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onCancel={() => {
        if (!saving) onClose()
      }}
      onOk={handleSave}
      confirmLoading={saving}
      width={780}
      destroyOnClose
      title={isZh ? '配置邮件头尾（全局共享模板）' : 'Shared Email Header & Footer'}
      okText={intl.formatMessage({ id: 'common.save' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
    >
      {backendHint && (
        <Alert
          type="info"
          showIcon
          className="mb-4"
          message={
            isZh
              ? '当前环境尚未返回已保存的全局邮件头尾配置，已加载默认模板；提交后需后端头尾接口返回成功才会生效。'
              : 'No saved header/footer config returned yet; loaded defaults. Saving requires backend persistence.'
          }
        />
      )}
      <Form layout="vertical" disabled={loading}>
        <Divider orientation="left" plain>
          {isZh ? '一、基础配置' : '1. Base Settings'}
        </Divider>
        <div className="grid grid-cols-2 gap-4">
          <Form.Item label={isZh ? '背景图 URL（750×140，JPG/JPEG/PNG）' : 'Header Background URL (750×140, JPG/JPEG/PNG)'} required>
            <Input
              value={config.backgroundImageUrl}
              placeholder="https://.../header-750x140.png"
              onChange={(e) => setConfig((prev) => ({ ...prev, backgroundImageUrl: e.target.value }))}
            />
          </Form.Item>
          <Form.Item label={isZh ? '公司 Logo URL（320×100，JPG/JPEG/PNG）' : 'Company Logo URL (320×100, JPG/JPEG/PNG)'} required>
            <Input
              value={config.logoUrl}
              placeholder="https://.../logo-320x100.png"
              onChange={(e) => setConfig((prev) => ({ ...prev, logoUrl: e.target.value }))}
            />
          </Form.Item>
          <Form.Item label={isZh ? '主题色' : 'Theme Mode'}>
            <Radio.Group
              value={config.themeMode}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  themeMode: e.target.value,
                  footerBgColor: e.target.value === 'DARK' ? '#14171F' : '#F5F7FA'
                }))
              }
              options={[
                { label: isZh ? '暗色（默认）' : 'Dark (Default)', value: 'DARK' },
                { label: isZh ? '亮色' : 'Light', value: 'LIGHT' }
              ]}
            />
          </Form.Item>
          <Form.Item label={isZh ? '底部背景色' : 'Footer Background Color'}>
            <Input
              value={config.footerBgColor}
              onChange={(e) => setConfig((prev) => ({ ...prev, footerBgColor: e.target.value }))}
              placeholder="#14171F"
            />
          </Form.Item>
        </div>

        <Divider orientation="left" plain>
          {isZh ? '二、下载资源（APP 下载，最多 2 项）' : '2. App Downloads (max 2)'}
        </Divider>
        <Space direction="vertical" className="w-full mb-2">
          {config.appDownloads.map((item, index) => (
            <div key={item.id} className="flex items-center gap-2">
              <Select
                style={{ width: 150 }}
                value={item.store}
                options={APP_STORE_OPTIONS}
                onChange={(store) =>
                  setConfig((prev) => ({
                    ...prev,
                    appDownloads: prev.appDownloads.map((row, i) => (i === index ? { ...row, store } : row))
                  }))
                }
              />
              <Input
                value={item.url}
                placeholder={isZh ? '下载链接 URL' : 'Download URL'}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    appDownloads: prev.appDownloads.map((row, i) => (i === index ? { ...row, url: e.target.value } : row))
                  }))
                }
              />
              <Button
                icon={<ArrowUpOutlined />}
                disabled={index === 0}
                onClick={() => setConfig((prev) => ({ ...prev, appDownloads: moveItem(prev.appDownloads, index, -1) }))}
              />
              <Button
                icon={<ArrowDownOutlined />}
                disabled={index === config.appDownloads.length - 1}
                onClick={() => setConfig((prev) => ({ ...prev, appDownloads: moveItem(prev.appDownloads, index, 1) }))}
              />
              <Button danger icon={<DeleteOutlined />} onClick={() => removeAppDownload(index)} />
            </div>
          ))}
          {config.appDownloads.length < 2 && (
            <Button type="dashed" icon={<PlusOutlined />} onClick={addAppDownload}>
              {isZh ? '新增下载渠道' : 'Add Download Link'}
            </Button>
          )}
        </Space>

        <Divider orientation="left" plain>
          {isZh ? '三、社媒内容（11 个固定平台，可排序/删除）' : '3. Social Media (11 Fixed Platforms)'}
        </Divider>
        <Space direction="vertical" className="w-full mb-2">
          {config.socials.map((item, index) => (
            <div key={`${item.platform}-${index}`} className="flex items-center gap-2">
              <Select
                style={{ width: 150 }}
                value={item.platform}
                options={SOCIAL_PLATFORMS.map((platform) => ({
                  label: platform,
                  value: platform,
                  disabled: platform !== item.platform && config.socials.some((row) => row.platform === platform)
                }))}
                onChange={(platform) =>
                  setConfig((prev) => ({
                    ...prev,
                    socials: prev.socials.map((row, i) => (i === index ? { ...row, platform } : row))
                  }))
                }
              />
              <Input
                value={item.url}
                placeholder={`https://... (${item.platform})`}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    socials: prev.socials.map((row, i) => (i === index ? { ...row, url: e.target.value } : row))
                  }))
                }
              />
              <Button
                icon={<ArrowUpOutlined />}
                disabled={index === 0}
                onClick={() => setConfig((prev) => ({ ...prev, socials: moveItem(prev.socials, index, -1) }))}
              />
              <Button
                icon={<ArrowDownOutlined />}
                disabled={index === config.socials.length - 1}
                onClick={() => setConfig((prev) => ({ ...prev, socials: moveItem(prev.socials, index, 1) }))}
              />
              <Button danger icon={<DeleteOutlined />} onClick={() => removeSocial(index)} />
            </div>
          ))}
          {config.socials.length < SOCIAL_PLATFORMS.length && (
            <Button type="dashed" icon={<PlusOutlined />} onClick={addSocial}>
              {isZh ? '新增社媒平台' : 'Add Social Platform'}
            </Button>
          )}
        </Space>

        <Divider orientation="left" plain>
          {isZh ? '四、公司信息' : '4. Company Info'}
        </Divider>
        <Form.Item
          label={isZh ? '公司介绍（多语言，English 必填，限 2024 字）' : 'Company Introduction (English required, max 2024 chars)'}
          required
        >
          <Tabs
            size="small"
            activeKey={activeLang}
            onChange={setActiveLang}
            items={languages.map((lang) => ({
              key: lang.value,
              label: lang.value === 'en-US' ? `${lang.label} *` : lang.label,
              children: (
                <Input.TextArea
                  rows={3}
                  maxLength={2024}
                  showCount
                  value={config.companyIntroByLang[lang.value] || ''}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      companyIntroByLang: { ...prev.companyIntroByLang, [lang.value]: e.target.value }
                    }))
                  }
                />
              )
            }))}
          />
        </Form.Item>
        <Form.Item label={isZh ? '公司版权（限 50 字）' : 'Company Copyright (max 50 chars)'} required>
          <Input
            maxLength={50}
            showCount
            value={config.copyright}
            placeholder="© 2026 Company Name. All rights reserved."
            onChange={(e) => setConfig((prev) => ({ ...prev, copyright: e.target.value }))}
          />
        </Form.Item>
        <Typography.Text type="secondary" className="text-xs">
          {isZh
            ? '注：全站仅保留 1 套全局邮件头尾模板，对所有已启用的系统邮件模板生效。'
            : 'Note: A single global email header & footer applies across all enabled email templates.'}
        </Typography.Text>
      </Form>
    </Modal>
  )
}
