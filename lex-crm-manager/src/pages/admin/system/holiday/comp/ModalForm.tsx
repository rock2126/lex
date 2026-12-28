import { FormattedMessage, useIntl } from '@umijs/max'
import type { FormInstance } from 'antd'
import { message as antdMessage } from 'antd'
import { useMemo, useRef, useState } from 'react'

import Modal from '@/components/Admin/Modal'
import Hidden from '@/components/Base/Hidden'
import useCheckTabsForm from '@/hooks/useCheckTabsForm'
import { submitHoliday } from '@/services/api/tradeCore/holiday'
import { message } from '@/utils/message'

import { buildHolidayTimestampPair, detectShadowedDenyRules, parseHolidayDateTime, parseHolidaySymbols } from '../model'
import Regular from './form/Regular'
import Symbol from './form/Symbol'

type IProps = {
  trigger: JSX.Element
  info?: Holiday.HolidayPageListItem
  existingRules?: readonly Holiday.HolidayPageListItem[]
  reload?: () => void
}

type HolidayTabFormValues = {
  status?: boolean
  repeatYear?: boolean
  fullDayBlock?: boolean
  startDate?: string
  endDate?: string
  tradableStart?: string
  tradableEnd?: string
  describeInfo?: string
  symbolPaths?: string[]
}

export default function ModalForm({ trigger, info, existingRules = [], reload }: IProps) {
  const intl = useIntl()
  const regularRef = useRef<FormInstance>(null)
  const symbolRef = useRef<FormInstance>(null)

  const tabList = useMemo(
    () => [
      {
        label: intl.formatMessage({ id: 'mt.changgui' }),
        key: 'Regular',
        icon: 'qiehuan-gailan',
        component: Regular,
        ref: regularRef
      },
      {
        label: intl.formatMessage({ id: 'mt.symbol' }),
        key: 'Symbol',
        icon: 'pinzhong',
        component: Symbol,
        ref: symbolRef
      }
    ],
    [intl]
  )

  const [activeKey, setActiveKey] = useState<string>(tabList[0].key)
  const isAdd = !info?.id

  const { checkForm } = useCheckTabsForm({
    tabList,
    setActiveKey
  })

  const initialValues = useMemo<HolidayTabFormValues>(() => {
    if (!info) {
      const today = new Date().toISOString().slice(0, 10)
      return {
        status: true,
        repeatYear: false,
        fullDayBlock: true,
        startDate: today,
        endDate: today,
        tradableStart: '00:00',
        tradableEnd: '00:00',
        describeInfo: '',
        symbolPaths: []
      }
    }
    const parsed = parseHolidayDateTime(info.startTime, info.endTime)
    return {
      status: info.status === 'ENABLE',
      repeatYear: Boolean(info.repeatYear),
      fullDayBlock: parsed.isFullDayBlock,
      startDate: info.repeatYear ? parsed.startMonthDay : parsed.startDate,
      endDate: info.repeatYear ? parsed.endMonthDay : parsed.endDate,
      tradableStart: parsed.startHHmm,
      tradableEnd: parsed.endHHmm,
      describeInfo: info.describeInfo || '',
      symbolPaths: parseHolidaySymbols(info.symbols)
    }
  }, [info])

  return (
    <Modal
      trigger={trigger}
      title={<div>{isAdd ? <FormattedMessage id="mt.xinzengjiaqi" /> : <FormattedMessage id="mt.bianjijiaqi" />}</div>}
      onFinish={async () => {
        const formData = (await checkForm()) as HolidayTabFormValues | false
        if (!formData) return false

        const symbols = parseHolidaySymbols(formData.symbolPaths).join(',')
        const repeatYear = Boolean(formData.repeatYear)
        const isFullBlock = Boolean(formData.fullDayBlock)
        const startHHmm = isFullBlock ? '00:00' : formData.tradableStart || '00:00'
        const endHHmm = isFullBlock ? '00:00' : formData.tradableEnd || '00:00'
        const startDate = formData.startDate || new Date().toISOString().slice(0, 10)
        const endDate = formData.endDate || startDate

        const { startTime, endTime } = buildHolidayTimestampPair(repeatYear, startDate, endDate, startHHmm, endHHmm)

        const payload: Holiday.SubmitHolidayParams = {
          id: info?.id,
          startTime,
          endTime,
          symbols,
          status: formData.status ? 'ENABLE' : 'DISABLED',
          repeatYear,
          describeInfo: formData.describeInfo || ''
        }

        // Warn non-blockingly if this new DENY rule would be shadowed by an existing ALLOW rule
        const simulatedList = isAdd
          ? [...existingRules, payload]
          : existingRules.map((item) => (String(item.id) === String(info?.id) ? payload : item))
        const warnings = detectShadowedDenyRules(simulatedList)
        const newWarning = warnings.find((w) => w.shadowedRuleId === String(payload.id ?? `row-${simulatedList.length}`))
        if (newWarning) {
          antdMessage.warning(newWarning.reason)
        }

        const res = await submitHoliday(payload)
        const success = Boolean(res?.success)
        if (success) {
          message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
          reload?.()
        }
        return success
      }}
      tabList={tabList}
      tabActiveKey={activeKey}
      onChangeTab={(key) => setActiveKey(key)}
      afterClose={() => setActiveKey(tabList[0].key)}
    >
      {tabList.map((item) => {
        const Component = item.component
        return (
          <Hidden show={activeKey === item.key} key={item.key}>
            <Component ref={item.ref} initialValues={initialValues} />
          </Hidden>
        )
      })}
    </Modal>
  )
}
