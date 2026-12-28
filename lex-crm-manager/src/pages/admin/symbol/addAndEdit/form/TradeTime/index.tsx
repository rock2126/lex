import { ProFormText } from '@ant-design/pro-components'
import { FormattedMessage } from '@umijs/max'
import { Col, Form, FormInstance, message, Row, Select } from 'antd'
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'

import { transferWeekDay } from '@/constants/enum'
import { SessionRange, validateDailyInitTime } from '@/pages/admin/symbol/rules'
import { groupBy } from '@/utils'
import { formatTimeStr } from '@/utils/business'

import EditModal from './comp/EditModal'

type WeekDayKey = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY'

type TradeTimeRow = {
  weekDay: WeekDayKey
  trade: number[]
  price: number[]
  isAlone: boolean
}

type TradeTimeTabProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: Record<string, unknown>) => void
  initialValues?: Record<string, unknown>
  tabList?: Array<{ key: string; ref?: React.RefObject<FormInstance | undefined> }>
}

const DEFAULT_ROWS: TradeTimeRow[] = [
  { weekDay: 'MONDAY', trade: [0, 1440], price: [0, 1440], isAlone: false },
  { weekDay: 'TUESDAY', trade: [0, 1440], price: [0, 1440], isAlone: false },
  { weekDay: 'WEDNESDAY', trade: [0, 1440], price: [0, 1440], isAlone: false },
  { weekDay: 'THURSDAY', trade: [0, 1440], price: [0, 1440], isAlone: false },
  { weekDay: 'FRIDAY', trade: [0, 1440], price: [0, 1440], isAlone: false },
  { weekDay: 'SATURDAY', trade: [0, 1440], price: [0, 1440], isAlone: false },
  { weekDay: 'SUNDAY', trade: [0, 1440], price: [0, 1440], isAlone: false }
]

const TIMEZONE_OPTIONS = [
  'UTC+12:00',
  'UTC+11:00',
  'UTC+10:00',
  'UTC+09:00',
  'UTC+08:00',
  'UTC+07:00',
  'UTC+03:00',
  'UTC+02:00',
  'UTC+00:00',
  'UTC-04:00',
  'UTC-05:00'
].map((tz) => ({ label: tz, value: tz }))

export default forwardRef<FormInstance, TradeTimeTabProps>(({ style, onFieldsChange, onValuesChange, initialValues, tabList }, ref) => {
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [form] = Form.useForm()
  const [rows, setRows] = useState<TradeTimeRow[]>(DEFAULT_ROWS)

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    if (Array.isArray(initialValues?.tradeTimeConf) && initialValues.tradeTimeConf.length > 0) {
      setRows(initialValues.tradeTimeConf as TradeTimeRow[])
    }
    if (initialValues?.exchangeTimeZone) {
      form.setFieldValue('exchangeTimeZone', initialValues.exchangeTimeZone)
    }
  }, [initialValues, form])

  useEffect(() => {
    form.setFieldValue('tradeTimeConf', rows)
  }, [rows, form])

  const quotePriceForm = tabList?.find((item) => item?.key === 'QuotePrice')?.ref?.current

  const handleRowUpdated = (weekDay: string, values: { isAlone: boolean; price: number[]; trade: number[] }) => {
    const nextRows = rows.map((row) =>
      row.weekDay === weekDay
        ? {
            ...row,
            price: values.price,
            trade: values.trade,
            isAlone: values.isAlone
          }
        : row
    )

    const dailyInitTime =
      (quotePriceForm?.getFieldValue(['quotationConf', 'klineRuleConf', 'dailyInitTime']) as string | undefined) || '00:00'
    const weeklySessions: SessionRange[][] = nextRows.map((r) =>
      groupBy(r.price || [], 2).map((pair) => ({
        start: Number(pair[0] || 0),
        end: Number(pair[1] || 0)
      }))
    )
    const initCheck = validateDailyInitTime(dailyInitTime, weeklySessions)
    if (!initCheck.valid) {
      message.error('行情时间不能与初始化时间重叠')
      return
    }
    setRows(nextRows)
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
        <div className="w-full flex items-center justify-between pb-5">
          <div className="text-base font-semibold">
            <FormattedMessage id="mt.symbol.shezhidanrijiaoyishijianduan.biaoti" />
          </div>
          <Form.Item name="exchangeTimeZone" label="交易所时区" initialValue="UTC+08:00" className="mb-0">
            <Select style={{ width: 160 }} options={TIMEZONE_OPTIONS} />
          </Form.Item>
        </div>
        <div className="w-full grid border border-gray-220 rounded-[15px]">
          <Row className="border-b border-gray-150">
            <Col span={4} className="text-primary py-4 text-sm font-semibold text-center border-r border-gray-150">
              <FormattedMessage id="mt.xingqi" />
            </Col>
            <Col span={9} className="text-primary py-4 text-sm font-semibold text-center border-r border-gray-150">
              <FormattedMessage id="mt.baojia" />
            </Col>
            <Col span={9} className="text-primary py-4 text-sm font-semibold text-center border-r border-gray-150">
              <FormattedMessage id="mt.jiaoyi" />
            </Col>
            <Col span={2} className="text-primary py-4 text-sm font-semibold text-center">
              <FormattedMessage id="common.op" />
            </Col>
          </Row>
          {rows.map((item) => {
            const weekDayName = transferWeekDay(item.weekDay)
            return (
              <Row key={item.weekDay} className="border-b last:border-none border-gray-150">
                <Col className="text-sm text-center py-[10px] text-primary border-r border-gray-150" span={4}>
                  {weekDayName}
                </Col>
                <Col className="text-sm text-center py-[10px] text-secondary border-r border-gray-150" span={9}>
                  {formatTimeStr(item.price)}
                </Col>
                <Col className="text-sm text-center py-[10px] text-secondary border-r border-gray-150" span={9}>
                  {formatTimeStr(item.trade)}
                </Col>
                <EditModal
                  trigger={
                    <Col className="text-sm text-center py-[10px] text-primary hover:text-blue cursor-pointer" span={2}>
                      <FormattedMessage id="common.bianji" />
                    </Col>
                  }
                  info={{
                    ...item,
                    weekDayName
                  }}
                  onFinish={(values) => {
                    handleRowUpdated(item.weekDay, values)
                  }}
                />
              </Row>
            )
          })}
        </div>
      </div>
      <ProFormText hidden name="tradeTimeConf" />
    </Form>
  )
})
