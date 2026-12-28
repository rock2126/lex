import { Form, Input, message, Modal, Select } from 'antd'
import { useEffect, useState } from 'react'

import type { SmsConfigItem, SmsProviderCategory } from '@/services/api/sms'
import { submitSms } from '@/services/api/sms'

import { getSmsProviderOption, SMS_PROVIDER_OPTIONS, SMS_STATUS_DISABLE, validateSmsGatewayPayload } from '../../smsHelpers'

interface GatewayFormValues {
  smsCode: string
  category: SmsProviderCategory
  accessKey: string
  secretKey?: string
  regionId?: string
  signName: string
  templateId?: string
  remark?: string
}

interface GatewayModalFormProps {
  open: boolean
  editingRecord?: SmsConfigItem | null
  onCancel: () => void
  onSuccess: () => void
}

export default function GatewayModalForm({ open, editingRecord, onCancel, onSuccess }: GatewayModalFormProps) {
  const [form] = Form.useForm<GatewayFormValues>()
  const [submitting, setSubmitting] = useState(false)
  const selectedCategory = Form.useWatch('category', form) ?? 3
  const providerMeta = getSmsProviderOption(selectedCategory)
  const isEdit = Boolean(editingRecord?.id)

  useEffect(() => {
    if (!open) return
    if (editingRecord) {
      form.setFieldsValue({
        smsCode: editingRecord.smsCode || '',
        category: editingRecord.category || 3,
        accessKey: editingRecord.accessKey || '',
        secretKey: '',
        regionId: editingRecord.regionId || '',
        signName: editingRecord.signName || '',
        templateId: editingRecord.templateId || '',
        remark: editingRecord.remark || ''
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ category: 3 })
    }
  }, [open, editingRecord, form])

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const validation = validateSmsGatewayPayload({
        ...(editingRecord?.id ? { id: String(editingRecord.id) } : {}),
        smsCode: values.smsCode,
        category: values.category,
        accessKey: values.accessKey,
        secretKey: values.secretKey || editingRecord?.secretKey,
        regionId: values.regionId,
        signName: values.signName,
        templateId: values.templateId,
        remark: values.remark,
        status: editingRecord?.status ?? SMS_STATUS_DISABLE
      })

      if (!validation.valid || !validation.data) {
        message.error(validation.error || '请检查短信网关配置')
        return
      }

      setSubmitting(true)
      const res = await submitSms(validation.data)
      if (res?.success) {
        message.success(isEdit ? '短信网关更新成功' : '短信网关新增成功')
        onSuccess()
      } else {
        message.error(res?.message || res?.msg || '保存短信网关失败')
      }
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) {
        return
      }
      message.error('保存短信网关失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={isEdit ? '编辑短信网关' : '新增短信网关'}
      width={680}
      centered
      destroyOnClose
      maskClosable={false}
      confirmLoading={submitting}
      okText="保存"
      cancelText="取消"
      onCancel={onCancel}
      onOk={handleSubmit}
    >
      <Form form={form} layout="vertical" className="mt-2">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
          <Form.Item name="smsCode" label="网关资源编号 (smsCode)" rules={[{ required: true, message: '请输入唯一的资源编号' }]}>
            <Input placeholder="例如：aliyun-otp-prod" maxLength={64} />
          </Form.Item>

          <Form.Item name="category" label="通道服务商" rules={[{ required: true, message: '请选择通道服务商' }]}>
            <Select
              options={SMS_PROVIDER_OPTIONS.map((item) => ({
                label: item.label,
                value: item.value
              }))}
            />
          </Form.Item>

          <Form.Item
            name="accessKey"
            label={providerMeta.accessKeyLabel}
            rules={[{ required: true, message: `请输入 ${providerMeta.accessKeyLabel}` }]}
          >
            <Input placeholder={`输入 ${providerMeta.accessKeyLabel}`} autoComplete="off" />
          </Form.Item>

          <Form.Item
            name="secretKey"
            label={providerMeta.secretKeyLabel}
            rules={isEdit ? [] : [{ required: true, message: `请输入 ${providerMeta.secretKeyLabel}` }]}
            extra={isEdit ? '留空表示保持原有密钥不变' : undefined}
          >
            <Input.Password placeholder={isEdit ? '留空则不修改密钥' : `输入 ${providerMeta.secretKeyLabel}`} autoComplete="new-password" />
          </Form.Item>

          <Form.Item name="regionId" label={providerMeta.regionLabel}>
            <Input placeholder={selectedCategory === 3 ? '例如：cn-hangzhou' : '可选区域或回调端点'} />
          </Form.Item>

          <Form.Item
            name="signName"
            label={providerMeta.signNameLabel}
            rules={[{ required: true, message: `请输入 ${providerMeta.signNameLabel}` }]}
          >
            <Input placeholder={`输入 ${providerMeta.signNameLabel}`} />
          </Form.Item>

          <Form.Item name="templateId" label={providerMeta.templateIdLabel} className="md:col-span-2">
            <Input placeholder={`输入 ${providerMeta.templateIdLabel}（可选）`} />
          </Form.Item>

          <Form.Item name="remark" label="备注说明" className="md:col-span-2">
            <Input.TextArea rows={3} placeholder="记录通道用途、回调地址或限制说明" maxLength={500} />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  )
}
