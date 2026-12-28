import { ProFormSwitch } from '@ant-design/pro-components'
import { FormattedMessage, getLocale, useIntl } from '@umijs/max'
import type { FormInstance } from 'antd'
import { Alert, DatePicker, Form, Input } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { forwardRef, useEffect, useImperativeHandle } from 'react'

import ProFormText from '@/components/Admin/Form/ProFormText'

type RegularFormValues = {
  status?: boolean
  repeatYear?: boolean
  fullDayBlock?: boolean
  startDate?: string
  endDate?: string
  tradableStart?: string
  tradableEnd?: string
  describeInfo?: string
}

type IProps = {
  style?: React.CSSProperties
  initialValues?: RegularFormValues
}

const COPY = {
  'zh-CN': {
    fullDayBlock: '全天不可交易（00:00 - 00:00）',
    startDate: '开始日期',
    endDate: '结束日期',
    startMonthDay: '开始月日（MM-DD）',
    endMonthDay: '结束月日（MM-DD）',
    tradableStart: '可交易开始时间（HH:mm）',
    tradableEnd: '可交易结束时间（HH:mm）',
    hintBlock: '当前为全天禁止交易规则（DENY，00:00 - 00:00）。如需设置分段可交易，请关闭全天禁止并在下方规则中添加允许时段。',
    hintAllow: '当前为允许交易时段规则（ALLOW）。可覆盖优先级更高的禁止规则，但不会被后续禁止规则覆盖。',
    invalidTime: '请输入有效的 HH:mm 时间格式（00:00 - 24:00）',
    endAfterStart: '可交易结束时间必须大于开始时间（或同时设为 00:00 表示全天禁交易）'
  },
  'zh-TW': {
    fullDayBlock: '全天不可交易（00:00 - 00:00）',
    startDate: '開始日期',
    endDate: '結束日期',
    startMonthDay: '開始月日（MM-DD）',
    endMonthDay: '結束月日（MM-DD）',
    tradableStart: '可交易開始時間（HH:mm）',
    tradableEnd: '可交易結束時間（HH:mm）',
    hintBlock: '目前為全天禁止交易規則（DENY，00:00 - 00:00）。如需設定分段可交易，請關閉全天禁止並在下方規則中新增允許時段。',
    hintAllow: '目前為允許交易時段規則（ALLOW）。可覆蓋優先級更高的禁止規則，但不會被後續禁止規則覆蓋。',
    invalidTime: '請輸入有效的 HH:mm 時間格式（00:00 - 24:00）',
    endAfterStart: '可交易結束時間必須大於開始時間（或同時設為 00:00 表示全天禁交易）'
  },
  'en-US': {
    fullDayBlock: 'Full-Day Block (00:00 - 00:00)',
    startDate: 'Start Date',
    endDate: 'End Date',
    startMonthDay: 'Start Month-Day (MM-DD)',
    endMonthDay: 'End Month-Day (MM-DD)',
    tradableStart: 'Tradable Start (HH:mm)',
    tradableEnd: 'Tradable End (HH:mm)',
    hintBlock: 'Full-day DENY rule (00:00 - 00:00). Place ALLOW rules below this rule to open specific trading windows.',
    hintAllow: 'ALLOW window rule. Overrides earlier DENY rules and cannot be overridden by later DENY rules.',
    invalidTime: 'Enter valid HH:mm time (00:00 - 24:00)',
    endAfterStart: 'End time must be after start time (or use 00:00 - 00:00 for full-day block)'
  }
} as const

function toHHmmMinutes(val?: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(String(val || '').trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h === 24 && m === 0) return 1440
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 60 + m
}

function parseDateValue(raw: string | undefined, repeatYear: boolean): Dayjs | null {
  if (!raw) return null
  const normalized = repeatYear && raw.length === 5 ? `2000-${raw}` : raw
  const d = dayjs(normalized)
  return d.isValid() ? d : null
}

const Regular = forwardRef<FormInstance, IProps>(({ style, initialValues }, ref) => {
  const intl = useIntl()
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const [form] = Form.useForm<RegularFormValues>()

  const repeatYear = Boolean(Form.useWatch('repeatYear', form))
  const fullDayBlock = Boolean(Form.useWatch('fullDayBlock', form))
  const tradableStart = Form.useWatch('tradableStart', form)
  const tradableEnd = Form.useWatch('tradableEnd', form)

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    if (initialValues) {
      form.setFieldsValue(initialValues)
    }
  }, [initialValues, form])

  useEffect(() => {
    if (fullDayBlock) {
      form.setFieldsValue({ tradableStart: '00:00', tradableEnd: '00:00' })
    }
  }, [fullDayBlock, form])

  const dateFormat = repeatYear ? 'MM-DD' : 'YYYY-MM-DD'

  return (
    <Form form={form} initialValues={initialValues} layout="vertical" style={style}>
      <div className="flex flex-wrap items-center gap-6 mb-4">
        <div className="flex items-center">
          <ProFormSwitch name="status" noStyle />
          <span className="text-primary text-sm pl-2 font-semibold">
            <FormattedMessage id="mt.qiyong" />
          </span>
        </div>
        <div className="flex items-center">
          <ProFormSwitch
            name="repeatYear"
            noStyle
            fieldProps={{
              onChange: (checked) => {
                const curStart = form.getFieldValue('startDate') as string | undefined
                const curEnd = form.getFieldValue('endDate') as string | undefined
                if (checked) {
                  form.setFieldsValue({
                    startDate: curStart ? curStart.slice(-5) : dayjs().format('MM-DD'),
                    endDate: curEnd ? curEnd.slice(-5) : dayjs().format('MM-DD')
                  })
                } else {
                  const year = dayjs().format('YYYY')
                  form.setFieldsValue({
                    startDate: curStart && curStart.length === 5 ? `${year}-${curStart}` : curStart || dayjs().format('YYYY-MM-DD'),
                    endDate: curEnd && curEnd.length === 5 ? `${year}-${curEnd}` : curEnd || dayjs().format('YYYY-MM-DD')
                  })
                }
              }
            }}
          />
          <span className="text-primary text-sm pl-2 font-semibold">
            <FormattedMessage id="mt.shifoumeinian" />
          </span>
        </div>
        <div className="flex items-center">
          <ProFormSwitch name="fullDayBlock" noStyle />
          <span className="text-primary text-sm pl-2 font-semibold">{t.fullDayBlock}</span>
        </div>
      </div>

      <Alert
        type={fullDayBlock || (tradableStart === '00:00' && tradableEnd === '00:00') ? 'warning' : 'info'}
        showIcon
        className="mb-4"
        message={fullDayBlock || (tradableStart === '00:00' && tradableEnd === '00:00') ? t.hintBlock : t.hintAllow}
      />

      <div className="w-full grid grid-cols-2 gap-x-[36px] gap-y-4">
        <Form.Item
          name="startDate"
          label={repeatYear ? t.startMonthDay : t.startDate}
          rules={[{ required: true, message: intl.formatMessage({ id: 'mt.xuanzekaishishijian' }) }]}
          getValueProps={(value: string | undefined) => ({ value: parseDateValue(value, repeatYear) })}
          getValueFromEvent={(val: Dayjs | null) => (val ? val.format(dateFormat) : '')}
        >
          <DatePicker format={dateFormat} size="large" className="w-full" allowClear={false} />
        </Form.Item>

        <Form.Item
          name="endDate"
          label={repeatYear ? t.endMonthDay : t.endDate}
          rules={[{ required: true, message: intl.formatMessage({ id: 'mt.xuanjieshushishijian' }) }]}
          getValueProps={(value: string | undefined) => ({ value: parseDateValue(value, repeatYear) })}
          getValueFromEvent={(val: Dayjs | null) => (val ? val.format(dateFormat) : '')}
        >
          <DatePicker format={dateFormat} size="large" className="w-full" allowClear={false} />
        </Form.Item>

        <Form.Item
          name="tradableStart"
          label={t.tradableStart}
          rules={[
            {
              required: true,
              validator: async (_, value: string) => {
                if (toHHmmMinutes(value) === null) {
                  return Promise.reject(new Error(t.invalidTime))
                }
                return Promise.resolve()
              }
            }
          ]}
        >
          <Input size="large" placeholder="00:00" disabled={fullDayBlock} />
        </Form.Item>

        <Form.Item
          name="tradableEnd"
          label={t.tradableEnd}
          dependencies={['tradableStart', 'fullDayBlock']}
          rules={[
            {
              required: true,
              validator: async (_, value: string) => {
                const startM = toHHmmMinutes(form.getFieldValue('tradableStart') as string)
                const endM = toHHmmMinutes(value)
                if (endM === null) {
                  return Promise.reject(new Error(t.invalidTime))
                }
                if (startM === 0 && endM === 0) {
                  return Promise.resolve()
                }
                if (startM !== null && endM <= startM) {
                  return Promise.reject(new Error(t.endAfterStart))
                }
                return Promise.resolve()
              }
            }
          ]}
        >
          <Input size="large" placeholder="00:00" disabled={fullDayBlock} />
        </Form.Item>

        <div className="col-span-2">
          <ProFormText name="describeInfo" label={intl.formatMessage({ id: 'mt.miaoshu' })} />
        </div>
      </div>
    </Form>
  )
})

export default Regular
