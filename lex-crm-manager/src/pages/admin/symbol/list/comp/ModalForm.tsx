import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { useIntl } from '@umijs/max'
import { Alert, Button, Form, Input, message, Radio, Select, Space } from 'antd'
import { useEffect, useMemo, useState } from 'react'

import Modal from '@/components/Admin/ModalForm'
import {
  CategoryTreeNode,
  checkCategoryPositionGuard,
  LocaleCode,
  LocaleNameMap,
  SUPPORTED_13_LOCALES,
  validateCategoryLocaleNames
} from '@/pages/admin/symbol/rules'

export type CategoryModalFormValues = {
  localeNames: LocaleNameMap
  title: string
  iconUrl?: string
  status: 'ENABLE' | 'DISABLED'
}

type CategoryModalProps = {
  title: React.ReactNode
  open: boolean
  info?: CategoryTreeNode
  siblings: readonly CategoryTreeNode[]
  onClose: () => void
  onFinish: (values: CategoryModalFormValues) => Promise<void> | void
}

const DEFAULT_LOCALE_LIST: LocaleCode[] = ['en-US', 'zh-CN']

function resolveCurrentLocaleCode(umiLocale: string): LocaleCode {
  const matched = SUPPORTED_13_LOCALES.find((item) => item.code.toLowerCase() === umiLocale.toLowerCase())
  return matched ? matched.code : 'zh-CN'
}

export default function ModalForm({ info, open, onClose, onFinish, title, siblings }: CategoryModalProps) {
  const intl = useIntl()
  const [form] = Form.useForm<CategoryModalFormValues>()
  const currentUmiLocale = resolveCurrentLocaleCode(intl.locale || 'zh-CN')
  const [activeLocales, setActiveLocales] = useState<LocaleCode[]>(DEFAULT_LOCALE_LIST)
  const [pendingLocale, setPendingLocale] = useState<LocaleCode | undefined>(undefined)

  useEffect(() => {
    if (!open) return
    const existingMap: LocaleNameMap = { ...(info?.localeNames || {}) }
    if (info?.title && !existingMap['en-US']) {
      existingMap['en-US'] = info.title
    }
    const initialSet = new Set<LocaleCode>(['en-US', currentUmiLocale])
    Object.keys(existingMap).forEach((k) => {
      if (SUPPORTED_13_LOCALES.some((item) => item.code === k)) {
        initialSet.add(k as LocaleCode)
      }
    })
    const ordered = SUPPORTED_13_LOCALES.filter((item) => initialSet.has(item.code)).map((item) => item.code)
    setActiveLocales(ordered)
    form.setFieldsValue({
      localeNames: existingMap,
      title: existingMap['en-US'] || info?.title || '',
      iconUrl: info?.iconUrl || '',
      status: info?.status || 'ENABLE'
    })
  }, [info, open, currentUmiLocale, form])

  const remainingLocales = useMemo(() => SUPPORTED_13_LOCALES.filter((item) => !activeLocales.includes(item.code)), [activeLocales])

  const watchedStatus = Form.useWatch('status', form)
  const disableWarning = useMemo(() => {
    if (!info || watchedStatus !== 'DISABLED') return undefined
    const guard = checkCategoryPositionGuard(info, 'disable')
    return guard.warning
  }, [info, watchedStatus])

  const handleAddLocale = () => {
    const nextCode = pendingLocale || remainingLocales[0]?.code
    if (!nextCode || activeLocales.includes(nextCode)) return
    setActiveLocales((prev) => [...prev, nextCode])
    setPendingLocale(undefined)
  }

  const handleRemoveLocale = (code: LocaleCode) => {
    if (code === 'en-US') return
    setActiveLocales((prev) => prev.filter((item) => item !== code))
    const currentMap = form.getFieldValue('localeNames') as LocaleNameMap | undefined
    if (currentMap) {
      const nextMap = { ...currentMap }
      delete nextMap[code]
      form.setFieldValue('localeNames', nextMap)
    }
  }

  return (
    <Modal
      title={title}
      open={open}
      onFinish={async (values) => {
        const typedValues = values as CategoryModalFormValues
        const cleanedMap: LocaleNameMap = {}
        activeLocales.forEach((code) => {
          const val = typedValues.localeNames?.[code]
          if (typeof val === 'string' && val.trim()) {
            cleanedMap[code] = val.trim()
          }
        })

        const validation = validateCategoryLocaleNames({
          localeNames: cleanedMap,
          siblings,
          editingId: info?.id
        })
        if (!validation.valid) {
          message.error(validation.error || '类别名称校验失败')
          return false
        }

        await onFinish({
          localeNames: cleanedMap,
          title: cleanedMap['en-US'] || '',
          iconUrl: (typedValues.iconUrl || '').trim() || undefined,
          status: typedValues.status || 'ENABLE'
        })
        return true
      }}
      form={form}
      width={620}
      afterClose={() => {
        onClose()
        form.resetFields()
      }}
      onCancel={() => {
        onClose()
      }}
    >
      <div className="space-y-4">
        <div className="text-xs text-gray-500">
          支持最多 13 种语言名称。English 为必填项且不可删除（客户端缺省语言将回退展示 English）；同级目录名称不可重复，不支持 !/\?,*。
        </div>

        {activeLocales.map((code) => {
          const meta = SUPPORTED_13_LOCALES.find((item) => item.code === code)
          const isRequired = code === 'en-US'
          return (
            <div key={code} className="flex items-start gap-2">
              <Form.Item
                className="flex-1 mb-2"
                label={meta?.label || code}
                name={['localeNames', code]}
                rules={
                  isRequired
                    ? [
                        { required: true, message: '请输入 English 类别名称' },
                        { max: 256, message: '不可超过 256 个字符' }
                      ]
                    : [{ max: 256, message: '不可超过 256 个字符' }]
                }
              >
                <Input placeholder={`输入 ${meta?.label || code} 名称`} maxLength={256} />
              </Form.Item>
              {!isRequired && (
                <Button type="text" danger icon={<DeleteOutlined />} className="mt-[30px]" onClick={() => handleRemoveLocale(code)} />
              )}
            </div>
          )
        })}

        {remainingLocales.length > 0 && (
          <Space className="w-full" align="center">
            <Select
              style={{ width: 240 }}
              placeholder="选择要添加的语言"
              value={pendingLocale}
              onChange={(val: LocaleCode) => setPendingLocale(val)}
              options={remainingLocales.map((item) => ({ label: item.label, value: item.code }))}
            />
            <Button icon={<PlusOutlined />} onClick={handleAddLocale}>
              添加语言
            </Button>
          </Space>
        )}

        <Form.Item label="类别图标 URL（默认不设置）" name="iconUrl" className="mb-2">
          <Input
            placeholder="可选，输入图标地址"
            allowClear
            addonAfter={
              <a
                onClick={() => {
                  form.setFieldValue('iconUrl', '')
                }}
              >
                清除
              </a>
            }
          />
        </Form.Item>

        <Form.Item label={intl.formatMessage({ id: 'common.status' })} name="status" initialValue="ENABLE" className="mb-2">
          <Radio.Group
            options={[
              { label: '启用', value: 'ENABLE' },
              { label: '禁用', value: 'DISABLED' }
            ]}
          />
        </Form.Item>

        {disableWarning && <Alert type="warning" showIcon message={disableWarning} />}
      </div>
    </Modal>
  )
}
