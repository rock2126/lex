import { SettingOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Alert, Button, Form, FormInstance, Input, InputNumber, Select, Space, Switch, Tag } from 'antd'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react'

import FormInputPresets from '@/components/Admin/Form/FormInputPresets'
import ProFormDigit from '@/components/Admin/Form/ProFormDigit'
import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import { ChartDrawMode, isPriceFilterForceDisabled, SessionRange, validateThreeTierPriceFilter } from '@/pages/admin/symbol/rules'
import { groupBy } from '@/utils'

import KlineRuleModal from './KlineRuleModal'

type QuotePriceTabProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: Record<string, unknown>) => void
  initialValues?: Record<string, unknown>
  tabList?: Array<{ key: string; ref?: React.RefObject<FormInstance | undefined> }>
}

type TradeTimeRow = {
  weekDay: string
  price?: number[]
}

export default forwardRef<FormInstance, QuotePriceTabProps>(({ style, onFieldsChange, onValuesChange, initialValues, tabList }, ref) => {
  const intl = useIntl()
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [form] = Form.useForm()
  const [klineModalOpen, setKlineModalOpen] = useState(false)

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    if (initialValues) {
      form.setFieldsValue(initialValues)
    }
  }, [initialValues, form])

  const regularForm = tabList?.find((item) => item?.key === 'Regular')?.ref?.current || undefined
  const tradeTimeForm = tabList?.find((item) => item?.key === 'TradeTime')?.ref?.current || undefined
  const watchedDepth = Form.useWatch('depthOfMarket', regularForm)
  const watchedTradeTime = Form.useWatch('tradeTimeConf', tradeTimeForm) as TradeTimeRow[] | undefined

  const minSpread = Form.useWatch(['quotationConf', 'minSpread'], form)
  const maxSpread = Form.useWatch(['quotationConf', 'maxSpread'], form)
  const ordinary = Form.useWatch(['quotationConf', 'ordinary'], form)
  const filterNum = Form.useWatch(['quotationConf', 'filterNum'], form)
  const chartMode = (Form.useWatch(['quotationConf', 'chartMode'], form) || 'BID') as ChartDrawMode
  const klineRuleConf = Form.useWatch(['quotationConf', 'klineRuleConf'], form) as Symbol.KlineRuleConf | undefined

  const marketDepthNum = Number(watchedDepth || 0)
  const effectiveChartMode: ChartDrawMode = marketDepthNum > 0 ? 'LAST' : chartMode
  const priceFilterDisabled = isPriceFilterForceDisabled(effectiveChartMode, marketDepthNum)

  useEffect(() => {
    if (marketDepthNum > 0 && chartMode !== 'LAST') {
      form.setFieldValue(['quotationConf', 'chartMode'], 'LAST')
    }
  }, [marketDepthNum, chartMode, form])

  const weeklyQuoteSessions = useMemo<SessionRange[][]>(() => {
    const rows = Array.isArray(watchedTradeTime) ? watchedTradeTime : []
    return rows.map((row) =>
      groupBy(row.price || [], 2).map((pair) => ({
        start: Number(pair[0] || 0),
        end: Number(pair[1] || 0)
      }))
    )
  }, [watchedTradeTime])

  const validateThreeTierFilterField = async () => {
    if (priceFilterDisabled) return Promise.resolve()
    const pf = form.getFieldValue(['quotationConf', 'priceFilter']) || {}
    const check = validateThreeTierPriceFilter(pf)
    if (!check.valid) {
      return Promise.reject(new Error(check.error))
    }
    return Promise.resolve()
  }

  return (
    <Form
      onValuesChange={(_, allValues) => {
        const next = { ...formData, ...allValues }
        setFormData(next)
        onValuesChange?.(next)
      }}
      onFieldsChange={(changedFields, allFields) => {
        onFieldsChange?.(changedFields, allFields)
      }}
      initialValues={initialValues}
      form={form}
      layout="vertical"
      style={style}
    >
      <div className="flex items-start flex-col w-full">
        <div className="w-full flex items-center justify-between pb-6">
          <div className="text-base font-semibold">
            <FormattedMessage id="mt.symbol.baojia.biaoti" />
          </div>
          <Space>
            <Tag color="blue">每日初始化：{klineRuleConf?.dailyInitTime || '00:00'}</Tag>
            <Button icon={<SettingOutlined />} onClick={() => setKlineModalOpen(true)}>
              K 线绘制规则 &gt;&gt;
            </Button>
          </Space>
        </div>

        <div className="w-full grid grid-cols-2 gap-x-10 gap-y-4 mb-6 p-5 border border-gray-200 rounded-xl">
          <div className="col-span-2 text-sm font-semibold text-primary">三层价格调整与基础行情设置</div>

          <Form.Item
            name={['quotationConf', 'chartMode']}
            label="图表绘制价格"
            initialValue="BID"
            extra={marketDepthNum > 0 ? '开启市场深度后强制按最新价绘制 K 线' : undefined}
          >
            <Select
              disabled={marketDepthNum > 0}
              options={[
                { label: '按卖价 (Bid)', value: 'BID' },
                { label: '按买价 (Ask)', value: 'ASK' },
                { label: '按最新价 (Last)', value: 'LAST' },
                { label: '按中间价 (Mid)', value: 'MID' }
              ]}
            />
          </Form.Item>

          <Form.Item
            name={['quotationConf', 'priceOffsetPoints']}
            label="Tier-1 价格偏移 (points)"
            extra="基于原始价格将买/卖/最新价同时偏移指定点数（可正可负）"
          >
            <Input placeholder="0" />
          </Form.Item>

          <Form.Item
            name={['quotationConf', 'delayQuoteMinutes']}
            label="延迟行情 (分钟, 0~1440)"
            initialValue={0}
            extra="非 0 时下单将拒绝并提示 Off quotes"
          >
            <InputNumber className="w-full" min={0} max={1440} precision={0} />
          </Form.Item>

          <Form.Item
            name={['quotationConf', 'priceBreakSeconds']}
            label="价格中断超时 (秒)"
            extra="长时间未收到报价自动禁用交易，直到新报价到来"
          >
            <InputNumber className="w-full" min={0} precision={0} />
          </Form.Item>

          <Form.Item name={['quotationConf', 'allowNegativePrice']} label="支持负数价格" valuePropName="checked">
            <Switch checkedChildren="支持" unCheckedChildren="不支持" />
          </Form.Item>
        </div>

        <div className="w-full mb-6 p-5 border border-gray-200 rounded-xl space-y-4">
          <div className="text-sm font-semibold text-primary">三档价格过滤（L1 小幅 / L2 大幅 / L3 异常，须满足 L1 &lt; L2 &lt; L3）</div>
          {priceFilterDisabled && (
            <Alert type="warning" showIcon message="开启市场深度或按最新价/中间价绘制 K 线时，强制关闭价格过滤功能。" />
          )}
          <div className="grid grid-cols-3 gap-4">
            <Form.Item
              name={['quotationConf', 'priceFilter', 'l1Points']}
              label="L1 小幅跳空幅度 (points)"
              rules={[{ validator: validateThreeTierFilterField }]}
            >
              <InputNumber className="w-full" min={0} precision={0} disabled={priceFilterDisabled} placeholder="0 表示关闭" />
            </Form.Item>
            <Form.Item name={['quotationConf', 'priceFilter', 'l1Ticks']} label="L1 连续几次后有效">
              <InputNumber className="w-full" min={0} precision={0} disabled={priceFilterDisabled} placeholder="如 3" />
            </Form.Item>
            <div />

            <Form.Item
              name={['quotationConf', 'priceFilter', 'l2Points']}
              label="L2 大幅跳空幅度 (points)"
              rules={[{ validator: validateThreeTierFilterField }]}
            >
              <InputNumber className="w-full" min={0} precision={0} disabled={priceFilterDisabled} placeholder="须大于 L1" />
            </Form.Item>
            <Form.Item name={['quotationConf', 'priceFilter', 'l2Ticks']} label="L2 连续几次后有效">
              <InputNumber className="w-full" min={0} precision={0} disabled={priceFilterDisabled} placeholder="如 3" />
            </Form.Item>
            <div />

            <Form.Item
              name={['quotationConf', 'priceFilter', 'l3Points']}
              label="L3 异常跳空直接丢弃 (points)"
              rules={[{ validator: validateThreeTierFilterField }]}
            >
              <InputNumber className="w-full" min={0} precision={0} disabled={priceFilterDisabled} placeholder="须大于 L2" />
            </Form.Item>
          </div>
        </div>

        <div className="w-full mb-6 p-5 border border-gray-200 rounded-xl">
          <div className="text-sm font-semibold text-primary mb-3">跳空状态检测（成对生效，任一为 0 则关闭）</div>
          <div className="grid grid-cols-2 gap-6">
            <Form.Item name={['quotationConf', 'gapConf', 'gapPoints']} label="有效跳空幅度 (points)">
              <InputNumber className="w-full" min={0} precision={0} placeholder="0 表示关闭" />
            </Form.Item>
            <Form.Item name={['quotationConf', 'gapConf', 'clearTicks']} label="清除跳空状态所需连续正常 Tick 数">
              <InputNumber className="w-full" min={0} precision={0} placeholder="如 3" />
            </Form.Item>
          </div>
        </div>

        <div className="w-full grid gap-y-5">
          <ProFormDigit
            name={['quotationConf', 'discard']}
            width={360}
            addonAfter={
              <span className="text pl-4 text-sm text-gray">
                <FormattedMessage id="mt.dianshu" />
              </span>
            }
            fieldProps={{ style: { width: 360 } }}
            maxLength={40}
            required={false}
            label={intl.formatMessage({ id: 'mt.diuqiguolvjibie' })}
          />
          <FormInputPresets
            name={['quotationConf', 'minSpread']}
            required={false}
            label={intl.formatMessage({ id: 'mt.zuixiaodiancha' })}
            options={[
              { label: <FormattedMessage id="mt.guanbi" />, value: '0' },
              { label: '2', value: '2' },
              { label: '4', value: '4' },
              { label: '6', value: '6' },
              { label: '10', value: '10' }
            ]}
            form={form}
            type="number"
            maxLength={40}
            width={360}
            help={
              <span className="text pl-4 text-sm text-gray">
                <FormattedMessage id="mt.dianshu" />
              </span>
            }
            formItemProps={{
              required: false,
              rules: [
                {
                  required: true,
                  validator(_rule, value) {
                    if (!maxSpread) {
                      setTimeout(() => {
                        form.validateFields([['quotationConf', 'maxSpread']])
                      }, 300)
                    }
                    if (!value && maxSpread) {
                      return Promise.reject(intl.formatMessage({ id: 'mt.minSpreadEmpty' }))
                    }
                    return Promise.resolve()
                  }
                }
              ]
            }}
          />
          <FormInputPresets
            name={['quotationConf', 'maxSpread']}
            required={false}
            label={intl.formatMessage({ id: 'mt.zuidadiancha' })}
            options={[
              { label: <FormattedMessage id="mt.guanbi" />, value: '0' },
              { label: '2', value: '2' },
              { label: '4', value: '4' },
              { label: '6', value: '6' },
              { label: '10', value: '10' }
            ]}
            form={form}
            type="number"
            maxLength={40}
            width={360}
            help={
              <span className="text pl-4 text-sm text-gray">
                <FormattedMessage id="mt.dianshu" />
              </span>
            }
            formItemProps={{
              required: false,
              rules: [
                {
                  required: true,
                  validator(_rule, value) {
                    if (!minSpread) {
                      setTimeout(() => {
                        form.validateFields([['quotationConf', 'minSpread']])
                      }, 300)
                    }
                    if (!value && minSpread) {
                      return Promise.reject(intl.formatMessage({ id: 'mt.maxSpreadEmpty' }))
                    }
                    return Promise.resolve()
                  }
                }
              ]
            }}
          />
          <ProFormDigit
            name={['quotationConf', 'ordinary']}
            width={360}
            addonAfter={
              <span className="text pl-4 text-sm text-gray">
                <FormattedMessage id="mt.dianshuTips" />
              </span>
            }
            maxLength={40}
            required={false}
            fieldProps={{ style: { width: 360 } }}
            label={intl.formatMessage({ id: 'mt.putongguolvjibie' })}
            formItemProps={{
              required: false,
              rules: [
                {
                  required: true,
                  validator(_rule, value) {
                    if (!filterNum) {
                      setTimeout(() => {
                        form.validateFields([['quotationConf', 'filterNum']])
                      }, 300)
                    }
                    if (!value && filterNum) {
                      return Promise.reject(intl.formatMessage({ id: 'mt.ordinaryEmpty' }))
                    }
                    return Promise.resolve()
                  }
                }
              ]
            }}
          />

          <ProFormSelect
            name={['quotationConf', 'filterNum']}
            label={intl.formatMessage({ id: 'mt.guolvcishu' })}
            options={Array.from({ length: 10 }, (_k, v) => ({ label: String(v + 1), value: String(v + 1) }))}
            required={false}
            width={360}
            addonAfter={
              <span className="text pl-4 text-sm text-gray">
                <FormattedMessage id="mt.gelianxuboajia" />
              </span>
            }
            showSearch={false}
            formItemProps={{
              required: false,
              rules: [
                {
                  required: true,
                  validator(_rule, value) {
                    if (!ordinary) {
                      setTimeout(() => {
                        form.validateFields([['quotationConf', 'ordinary']])
                      }, 300)
                    }
                    if (!value && ordinary) {
                      return Promise.reject(intl.formatMessage({ id: 'mt.filterNumEmpty' }))
                    }
                    return Promise.resolve()
                  }
                }
              ]
            }}
          />
        </div>

        <Form.Item name={['quotationConf', 'klineRuleConf']} hidden>
          <Input />
        </Form.Item>

        <KlineRuleModal
          open={klineModalOpen}
          initialValues={klineRuleConf}
          weeklyQuoteSessions={weeklyQuoteSessions}
          onClose={() => setKlineModalOpen(false)}
          onSave={(values) => {
            form.setFieldValue(['quotationConf', 'klineRuleConf'], values)
          }}
        />
      </div>
    </Form>
  )
})
