import { Alert, Button, Checkbox, Form, Input, message, Modal, Radio, Space } from 'antd'
import { useEffect } from 'react'

import { getNextInitTimeCountdown, SessionRange, validateDailyInitTime } from '@/pages/admin/symbol/rules'

export type KlineRuleModalProps = {
  open: boolean
  initialValues?: Symbol.KlineRuleConf
  weeklyQuoteSessions: readonly (readonly SessionRange[])[]
  onClose: () => void
  onSave: (values: Symbol.KlineRuleConf) => void
}

const DEFAULT_KLINE_RULES: Symbol.KlineRuleConf = {
  roundStartTime: true,
  forbidCrossSession: true,
  crossDayTradeDate: 'START_DAY',
  noQuoteMode: 'BREAK',
  mergeBeforeSession: false,
  mergeAfterSession: false,
  keepOutOfSessionQuotes: false,
  dailyInitTime: '00:00'
}

export default function KlineRuleModal({ open, initialValues, weeklyQuoteSessions, onClose, onSave }: KlineRuleModalProps) {
  const [form] = Form.useForm<Symbol.KlineRuleConf>()

  useEffect(() => {
    if (open) {
      form.setFieldsValue({ ...DEFAULT_KLINE_RULES, ...(initialValues || {}) })
    }
  }, [open, initialValues, form])

  const handleOk = async () => {
    const values = await form.validateFields()
    const initTime = (values.dailyInitTime || '00:00').trim()
    const check = validateDailyInitTime(initTime, weeklyQuoteSessions)
    if (!check.valid) {
      message.error(check.error || '初始化时间不能与行情时段重叠')
      return
    }
    const prevTime = initialValues?.dailyInitTime || '00:00'
    if (initTime !== prevTime) {
      const now = new Date()
      const nowHHmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const countdown = getNextInitTimeCountdown(initTime, nowHHmm)
      message.info(countdown.message)
    }
    onSave({ ...values, dailyInitTime: initTime })
    onClose()
  }

  return (
    <Modal
      open={open}
      title="K 线绘制规则与每日行情初始化时间"
      width={620}
      onOk={handleOk}
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose}>
          取消
        </Button>,
        <Button key="ok" type="primary" onClick={handleOk}>
          确定
        </Button>
      ]}
    >
      <Alert
        type="info"
        showIcon
        className="mb-4"
        message="每日行情初始化时间不可与非全天行情时段重叠；若 7 天行情均为全天（00:00~24:00）或空，初始化时间仅允许 00:00。"
      />
      <Form<Symbol.KlineRuleConf> form={form} layout="vertical" initialValues={DEFAULT_KLINE_RULES}>
        <Form.Item
          label="每日行情初始化时间（HH:mm）"
          name="dailyInitTime"
          rules={[
            { required: true, message: '请输入每日行情初始化时间' },
            { pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: '时间格式需为 HH:mm（00:00~23:59）' }
          ]}
        >
          <Input placeholder="00:00" style={{ width: 200 }} />
        </Form.Item>

        <Space direction="vertical" className="w-full mb-3">
          <Form.Item name="roundStartTime" valuePropName="checked" noStyle>
            <Checkbox>K 线起始时间不规范时，按 1/5/15/30/60/240 分钟取整</Checkbox>
          </Form.Item>
          <Form.Item name="forbidCrossSession" valuePropName="checked" noStyle>
            <Checkbox>禁止跨时段绘制 K 线</Checkbox>
          </Form.Item>
        </Space>

        <Form.Item label="行情时段跨天时，该交易日归属" name="crossDayTradeDate">
          <Radio.Group
            options={[
              { label: '按开始日计算', value: 'START_DAY' },
              { label: '按结束日计算', value: 'END_DAY' }
            ]}
          />
        </Form.Item>

        <Form.Item label="时段内无报价时 K 线绘制模式" name="noQuoteMode">
          <Radio.Group
            options={[
              { label: '中断模式（不绘制 K 线，直到收到新报价）', value: 'BREAK' },
              { label: '连续模式（使用最后一次报价绘制 K 线）', value: 'CONTINUOUS' }
            ]}
          />
        </Form.Item>

        <div className="border-t border-gray-100 pt-3">
          <div className="text-sm font-medium mb-2">行情时段外报价处理：</div>
          <Space direction="vertical">
            <Form.Item name="mergeBeforeSession" valuePropName="checked" noStyle>
              <Checkbox>行情时段开始前：视为有效，并入行情开始后的第一根 K 线</Checkbox>
            </Form.Item>
            <Form.Item name="mergeAfterSession" valuePropName="checked" noStyle>
              <Checkbox>行情时段结束后：视为有效，并入行情结束前的最后一根 K 线</Checkbox>
            </Form.Item>
            <Form.Item name="keepOutOfSessionQuotes" valuePropName="checked" noStyle>
              <Checkbox>保留行情时段之外收到的有效报价</Checkbox>
            </Form.Item>
          </Space>
        </div>
      </Form>
    </Modal>
  )
}
