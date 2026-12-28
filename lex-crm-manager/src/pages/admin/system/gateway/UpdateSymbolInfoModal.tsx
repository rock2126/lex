import { Alert, Col, Form, Input, InputNumber, message, Modal, Row, Select, Switch, Typography } from 'antd'
import React, { useEffect, useState } from 'react'

import type { AutoUpdateFrequency, GatewayRecord, UpdateSymbolInfoConfig } from '@/services/api/tradeEngine'
import { extractTradeEngineError, saveGatewayUpdateSymbolInfo } from '@/services/api/tradeEngine'

const { Paragraph } = Typography

export interface UpdateSymbolInfoModalProps {
  open: boolean
  gateway: GatewayRecord | null
  onCancel: () => void
  onSaved: () => void
}

const FREQUENCY_OPTIONS: Array<{ label: string; value: AutoUpdateFrequency }> = [
  { label: '实时（依赖 LP 变更推送）', value: 'REALTIME' },
  { label: '每天', value: 'DAILY' },
  { label: '每周', value: 'WEEKLY' },
  { label: '每月', value: 'MONTHLY' },
  { label: '每年', value: 'YEARLY' },
  { label: '定时（每 N 分钟 / 小时）', value: 'INTERVAL' },
  { label: '不启用', value: 'DISABLED' }
]

const WEEKDAY_OPTIONS = [
  { label: '星期日', value: 0 },
  { label: '星期一', value: 1 },
  { label: '星期二', value: 2 },
  { label: '星期三', value: 3 },
  { label: '星期四', value: 4 },
  { label: '星期五', value: 5 },
  { label: '星期六', value: 6 }
]

const DAY_OF_MONTH_OPTIONS = Array.from({ length: 31 }, (_, i) => ({ label: `${i + 1} 日`, value: i + 1 }))
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1} 月`, value: i + 1 }))

export const UpdateSymbolInfoModal: React.FC<UpdateSymbolInfoModalProps> = ({ open, gateway, onCancel, onSaved }) => {
  const [form] = Form.useForm<UpdateSymbolInfoConfig>()
  const [submitting, setSubmitting] = useState(false)
  const frequency = Form.useWatch('frequency', form) || 'DISABLED'
  const autoImport = Form.useWatch('autoImportNewSymbols', form)

  useEffect(() => {
    if (!open || !gateway) return
    const cfg = gateway.updateSymbolInfoConfig
    form.setFieldsValue({
      enabled: cfg?.enabled ?? false,
      frequency: cfg?.frequency ?? 'DISABLED',
      timeOfDay: cfg?.timeOfDay ?? '00:00:00',
      dayOfWeek: cfg?.dayOfWeek ?? 1,
      dayOfMonth: cfg?.dayOfMonth ?? 1,
      monthOfYear: cfg?.monthOfYear ?? 1,
      intervalValue: cfg?.intervalValue ?? 3,
      intervalUnit: cfg?.intervalUnit ?? 'HOUR',
      autoImportNewSymbols: cfg?.autoImportNewSymbols ?? false,
      targetInitCategory: cfg?.targetInitCategory || `init/${gateway.name}`,
      syncContractSpecs: cfg?.syncContractSpecs ?? true,
      syncTradingHours: cfg?.syncTradingHours ?? true,
      syncMargin: cfg?.syncMargin ?? true,
      syncSwap: cfg?.syncSwap ?? true
    })
  }, [open, gateway, form])

  const handleOk = async () => {
    if (!gateway) return
    const values = await form.validateFields()
    const payload: UpdateSymbolInfoConfig = {
      ...values,
      enabled: values.frequency !== 'DISABLED',
      targetInitCategory: values.targetInitCategory?.trim() || `init/${gateway.name}`
    }
    setSubmitting(true)
    try {
      const res = await saveGatewayUpdateSymbolInfo(gateway.id, payload)
      if (!res?.success) {
        message.error(extractTradeEngineError(res, '保存品种自动更新配置失败'))
        return
      }
      message.success('品种自动更新配置已保存')
      onSaved()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={`更新品种信息 - ${gateway?.name || ''}`}
      width={680}
      destroyOnClose
      maskClosable={false}
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={handleOk}
      okText="保存配置"
      cancelText="取消"
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="自动更新品种信息（主要适用于 CT4 - CT4 等支持完整规格拉取的网关）"
        description={
          <Paragraph style={{ marginBottom: 0, fontSize: 12 }}>
            按周期向上游 LP 拉取全量品种元数据，以「源品种代码 +
            后缀」结合映射规则比对本地存量品种，存在差异时自动覆盖合约规格、手数、交易时间、保证金与隔夜利息参数（不改动品种代码与后缀）。
          </Paragraph>
        }
      />

      <Form form={form} layout="vertical">
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item name="frequency" label="自动更新周期" rules={[{ required: true }]}>
              <Select options={FREQUENCY_OPTIONS} />
            </Form.Item>
          </Col>

          {(frequency === 'DAILY' || frequency === 'WEEKLY' || frequency === 'MONTHLY' || frequency === 'YEARLY') && (
            <Col span={12}>
              <Form.Item
                name="timeOfDay"
                label="执行时间点 (HH:mm:ss)"
                rules={[
                  { required: true, message: '请输入执行时间' },
                  { pattern: /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/, message: '格式为 HH:mm:ss（如 00:00:00）' }
                ]}
              >
                <Input placeholder="00:00:00" />
              </Form.Item>
            </Col>
          )}

          {frequency === 'WEEKLY' && (
            <Col span={12}>
              <Form.Item name="dayOfWeek" label="每周执行日" rules={[{ required: true }]}>
                <Select options={WEEKDAY_OPTIONS} />
              </Form.Item>
            </Col>
          )}

          {frequency === 'YEARLY' && (
            <Col span={12}>
              <Form.Item name="monthOfYear" label="月份" rules={[{ required: true }]}>
                <Select options={MONTH_OPTIONS} />
              </Form.Item>
            </Col>
          )}

          {(frequency === 'MONTHLY' || frequency === 'YEARLY') && (
            <Col span={12}>
              <Form.Item name="dayOfMonth" label="日期" rules={[{ required: true }]}>
                <Select options={DAY_OF_MONTH_OPTIONS} />
              </Form.Item>
            </Col>
          )}

          {frequency === 'INTERVAL' && (
            <>
              <Col span={6}>
                <Form.Item name="intervalValue" label="间隔数值" rules={[{ required: true }]}>
                  <InputNumber min={1} max={1440} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={6}>
                <Form.Item name="intervalUnit" label="间隔单位" rules={[{ required: true }]}>
                  <Select
                    options={[
                      { label: '分钟 / 次', value: 'MINUTE' },
                      { label: '小时 / 次', value: 'HOUR' }
                    ]}
                  />
                </Form.Item>
              </Col>
            </>
          )}
        </Row>

        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="autoImportNewSymbols"
              label="自动导入新品种"
              valuePropName="checked"
              extra={
                autoImport
                  ? '开启：上游出现新品种时自动导入至 init/网关名 禁用待审核分组。'
                  : '关闭：不自动新增品种，仅持续更新存量品种参数。'
              }
            >
              <Switch checkedChildren="是" unCheckedChildren="否" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="targetInitCategory" label="新品种待审核分组（默认禁用）">
              <Input disabled={!autoImport} placeholder={`init/${gateway?.name || 'gateway'}`} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col span={6}>
            <Form.Item name="syncContractSpecs" label="同步合约规格" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="syncTradingHours" label="同步交易时段" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="syncMargin" label="同步保证金" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="syncSwap" label="同步隔夜利息" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Modal>
  )
}

export default UpdateSymbolInfoModal
