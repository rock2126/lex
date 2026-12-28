import { Alert, Form, Input, message, Modal, Select, Switch } from 'antd'
import { useEffect, useState } from 'react'

import type { SmsConfigItem, SmsProviderCategory, SmsSceneCode, SmsTemplateItem } from '@/services/api/sms'
import { enableSms, getSmsList, submitSms } from '@/services/api/sms'

import {
  findDuplicateTemplateConflict,
  getSmsProviderLabel,
  isSmsEnabled,
  renderTemplatePreview,
  SMS_PROVIDER_OPTIONS,
  SMS_SCENE_OPTIONS,
  SMS_STATUS_DISABLE,
  SMS_STATUS_ENABLE,
  validateSmsTemplatePayload
} from '../../../smsHelpers'

interface TemplateFormValues {
  templateName: string
  gatewayId?: string
  smsCode: string
  category: SmsProviderCategory
  scenes: SmsSceneCode[]
  templateId: string
  signName: string
  content: string
  note?: string
  enabled: boolean
}

interface TemplateModalFormProps {
  open: boolean
  editingRecord?: SmsTemplateItem | null
  existingTemplates: SmsTemplateItem[]
  gateways: SmsConfigItem[]
  onCancel: () => void
  onSuccess: () => void
}

export default function TemplateModalForm({
  open,
  editingRecord,
  existingTemplates,
  gateways,
  onCancel,
  onSuccess
}: TemplateModalFormProps) {
  const [form] = Form.useForm<TemplateFormValues>()
  const [submitting, setSubmitting] = useState(false)
  const contentValue = Form.useWatch('content', form) || ''
  const isEdit = Boolean(editingRecord?.id)

  useEffect(() => {
    if (!open) return
    if (editingRecord) {
      form.setFieldsValue({
        templateName: editingRecord.templateName || editingRecord.smsCode,
        gatewayId: editingRecord.id,
        smsCode: editingRecord.smsCode,
        category: editingRecord.category || 3,
        scenes: editingRecord.scenes.length > 0 ? editingRecord.scenes : ['REGISTER_CODE'],
        templateId: editingRecord.templateId || '',
        signName: editingRecord.signName || '',
        content: editingRecord.content || '您的验证码为 #Message#，5 分钟内有效，请勿泄露给他人。',
        note: editingRecord.note || '',
        enabled: isSmsEnabled(editingRecord.status)
      })
    } else {
      const defaultGateway = gateways.find((g) => isSmsEnabled(g.status)) || gateways[0]
      form.resetFields()
      form.setFieldsValue({
        gatewayId: defaultGateway?.id,
        smsCode: defaultGateway ? `${defaultGateway.smsCode}-tpl` : '',
        category: defaultGateway?.category || 3,
        scenes: ['REGISTER_CODE'],
        signName: defaultGateway?.signName || '',
        content: '您的验证码为 #Message#，5 分钟内有效，请勿泄露给他人。',
        enabled: false
      })
    }
  }, [open, editingRecord, gateways, form])

  const handleGatewayChange = (gatewayId: string) => {
    const matched = gateways.find((item) => String(item.id) === String(gatewayId))
    if (!matched) return
    form.setFieldsValue({
      category: matched.category,
      signName: form.getFieldValue('signName') || matched.signName || ''
    })
  }

  const executeSave = async (values: TemplateFormValues, selectedGateway?: SmsConfigItem) => {
    const targetStatus = values.enabled ? SMS_STATUS_ENABLE : SMS_STATUS_DISABLE
    const validation = validateSmsTemplatePayload({
      ...(editingRecord?.id ? { id: String(editingRecord.id) } : {}),
      templateName: values.templateName,
      smsCode: values.smsCode,
      category: values.category,
      templateId: values.templateId,
      signName: values.signName,
      scenes: values.scenes,
      content: values.content,
      note: values.note,
      gatewayCode: selectedGateway?.smsCode || editingRecord?.gatewayCode || values.smsCode,
      accessKey: editingRecord?.accessKey || selectedGateway?.accessKey || '',
      secretKey: editingRecord?.secretKey || selectedGateway?.secretKey || '',
      regionId: editingRecord?.regionId || selectedGateway?.regionId || '',
      status: targetStatus
    })

    if (!validation.valid || !validation.data) {
      message.error(validation.error || '请检查短信模板信息')
      return
    }

    setSubmitting(true)
    try {
      const res = await submitSms(validation.data)
      if (!res?.success) {
        message.error(res?.message || res?.msg || '保存短信模板失败')
        return
      }

      if (values.enabled) {
        let targetId = editingRecord?.id ? String(editingRecord.id) : ''
        if (!targetId) {
          const listRes = await getSmsList({ smsCode: validation.data.smsCode, current: 1, size: 10 })
          const matched = (listRes?.data?.records || []).find((item) => item.smsCode === validation.data?.smsCode)
          if (matched?.id) targetId = String(matched.id)
        }
        if (targetId) {
          await enableSms(targetId)
        }
      }

      message.success(isEdit ? '短信模板更新成功' : '短信模板创建成功')
      onSuccess()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const selectedGateway = gateways.find((item) => String(item.id) === String(values.gatewayId))
      const conflict = findDuplicateTemplateConflict(
        {
          id: editingRecord?.id,
          category: values.category,
          scenes: values.scenes,
          status: values.enabled ? SMS_STATUS_ENABLE : SMS_STATUS_DISABLE
        },
        existingTemplates
      )

      if (conflict) {
        Modal.confirm({
          title: '存在重复模板',
          content: `重复的模板（与「${conflict.templateName}」冲突），继续“确定”将替换旧模板。`,
          okText: '确定',
          cancelText: '取消',
          onOk: () => executeSave(values, selectedGateway)
        })
        return
      }

      await executeSave(values, selectedGateway)
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) {
        return
      }
      message.error('保存短信模板失败，请稍后重试')
    }
  }

  return (
    <Modal
      open={open}
      title={isEdit ? '编辑短信模板' : '新增短信模板'}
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
          <Form.Item name="templateName" label="模板名称" rules={[{ required: true, message: '请输入模板名称' }]}>
            <Input placeholder="例如：注册手机验证码模板" maxLength={64} />
          </Form.Item>

          <Form.Item name="gatewayId" label="关联网关配置（复用凭证）">
            <Select
              allowClear
              placeholder="选择已有网关以继承凭证"
              onChange={handleGatewayChange}
              options={gateways.map((item) => ({
                value: String(item.id),
                label: `${item.smsCode} (${getSmsProviderLabel(item.category, item.categoryName)})`
              }))}
            />
          </Form.Item>

          <Form.Item name="smsCode" label="模板资源编号 (smsCode)" rules={[{ required: true, message: '请输入唯一的资源编号' }]}>
            <Input placeholder="例如：aliyun-register-otp" maxLength={64} />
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
            name="scenes"
            label="发送场景"
            rules={[{ required: true, message: '请至少选择一个发送场景' }]}
            className="md:col-span-2"
          >
            <Select
              mode="multiple"
              placeholder="选择模板适用场景"
              options={SMS_SCENE_OPTIONS.map((item) => ({
                label: `${item.label}（${item.description}）`,
                value: item.value
              }))}
            />
          </Form.Item>

          <Form.Item name="templateId" label="服务商模板 ID" rules={[{ required: true, message: '请输入服务商模板 ID' }]}>
            <Input placeholder="例如：SMS_123456789 / HX..." />
          </Form.Item>

          <Form.Item name="signName" label="短信签名 / 发送人 ID" rules={[{ required: true, message: '请输入短信签名' }]}>
            <Input placeholder="例如：LEX / MG..." />
          </Form.Item>

          <Form.Item
            name="content"
            label="模板内容"
            rules={[{ required: true, message: '请输入模板内容' }]}
            extra="支持使用 #Message# 或 ${code} 作为验证码占位符"
            className="md:col-span-2"
          >
            <Input.TextArea rows={3} placeholder="您的验证码为 #Message#，5 分钟内有效。" maxLength={500} />
          </Form.Item>

          {contentValue.trim() && (
            <div className="md:col-span-2 mb-4">
              <Alert type="info" showIcon message="模板预览" description={renderTemplatePreview(contentValue, '123456')} />
            </div>
          )}

          <Form.Item name="enabled" label="启用状态" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="禁用" />
          </Form.Item>

          <Form.Item name="note" label="备注">
            <Input placeholder="可选说明" maxLength={200} />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  )
}
