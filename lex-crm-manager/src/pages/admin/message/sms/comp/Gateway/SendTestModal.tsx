import { Alert, Form, Input, message, Modal, Radio, Select } from 'antd'
import { useEffect, useState } from 'react'

import type { SmsConfigItem } from '@/services/api/sms'
import { sendSmsMessage, sendSmsValidate } from '@/services/api/sms'

import { getSmsProviderLabel, validateTestSmsParams } from '../../smsHelpers'

interface SendTestFormValues {
  mode: 'validate' | 'message'
  code?: string
  nationCode?: string
  phones: string
  paramsJson?: string
}

interface SendTestModalProps {
  open: boolean
  gateways: SmsConfigItem[]
  defaultCode?: string
  onCancel: () => void
}

export default function SendTestModal({ open, gateways, defaultCode, onCancel }: SendTestModalProps) {
  const [form] = Form.useForm<SendTestFormValues>()
  const [submitting, setSubmitting] = useState(false)
  const mode = Form.useWatch('mode', form) ?? 'message'

  useEffect(() => {
    if (!open) return
    form.setFieldsValue({
      mode: defaultCode ? 'message' : 'validate',
      code: defaultCode || gateways[0]?.smsCode || '',
      nationCode: '86',
      phones: '',
      paramsJson: '{"code":"123456"}'
    })
  }, [open, defaultCode, gateways, form])

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const validation = validateTestSmsParams({
        mode: values.mode,
        code: values.code,
        nationCode: values.nationCode,
        phones: values.phones,
        paramsJson: values.paramsJson
      })

      if (!validation.valid || !validation.data) {
        message.error(validation.error || '请检查测试参数')
        return
      }

      setSubmitting(true)
      const res =
        validation.data.mode === 'validate'
          ? await sendSmsValidate({ phone: validation.data.phone })
          : await sendSmsMessage({
              code: validation.data.code,
              nationCode: validation.data.nationCode,
              phones: validation.data.phones,
              params: validation.data.params
            })

      if (res?.success) {
        message.success('测试短信已提交发送，请稍后在发送记录中查看结果')
        onCancel()
      } else {
        message.error(res?.message || res?.msg || '测试短信发送失败')
      }
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) {
        return
      }
      message.error('测试短信发送失败，请检查网关配置')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title="发送测试短信"
      width={560}
      centered
      destroyOnClose
      maskClosable={false}
      confirmLoading={submitting}
      okText="发送测试"
      cancelText="取消"
      onCancel={onCancel}
      onOk={handleSubmit}
    >
      <Alert type="info" showIcon className="mb-4" message="测试短信会调用真实短信通道接口，请仅使用内部测试手机号。" />

      <Form form={form} layout="vertical">
        <Form.Item name="mode" label="测试方式" rules={[{ required: true }]}>
          <Radio.Group>
            <Radio value="message">指定网关自定义参数</Radio>
            <Radio value="validate">默认启用网关验证码测试</Radio>
          </Radio.Group>
        </Form.Item>

        {mode === 'message' && (
          <>
            <Form.Item name="code" label="短信网关 (smsCode)" rules={[{ required: true, message: '请选择短信网关' }]}>
              <Select
                showSearch
                placeholder="选择已配置的短信网关"
                options={gateways.map((item) => ({
                  value: item.smsCode,
                  label: `${item.smsCode} (${getSmsProviderLabel(item.category, item.categoryName)})`
                }))}
              />
            </Form.Item>

            <Form.Item name="nationCode" label="国际区号" rules={[{ required: true, message: '请输入国际区号' }]}>
              <Input placeholder="例如：86 / 852 / 1" maxLength={6} />
            </Form.Item>
          </>
        )}

        <Form.Item
          name="phones"
          label={mode === 'validate' ? '接收手机号' : '接收手机号（多个用英文逗号分隔）'}
          rules={[{ required: true, message: '请输入接收手机号' }]}
        >
          <Input placeholder={mode === 'validate' ? '例如：13800138000' : '例如：13800138000,13900139000'} />
        </Form.Item>

        {mode === 'message' && (
          <Form.Item name="paramsJson" label="模板参数 (JSON)" rules={[{ required: true, message: '请输入模板 JSON 参数' }]}>
            <Input.TextArea rows={3} placeholder='{"code":"123456"}' />
          </Form.Item>
        )}
      </Form>
    </Modal>
  )
}
