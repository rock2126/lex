import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { ProFormSwitch } from '@ant-design/pro-components'
import { FormattedMessage, useParams, useSearchParams } from '@umijs/max'
import { Alert, Button, Input, message, Space } from 'antd'
import { forwardRef, useEffect, useState } from 'react'

import Modal from '@/components/Admin/ModalForm'
import {
  formatMinutesToHHmm,
  MAX_SUB_SESSIONS_PER_DAY,
  parseHHmmToMinutes,
  SessionRange,
  validateMultiSessions
} from '@/pages/admin/symbol/rules'
import { groupBy } from '@/utils'

type SessionInputRow = {
  startText: string
  endText: string
}

export type TradeTimeEditInfo = {
  weekDay: string
  weekDayName: string
  isAlone: boolean
  price: number[]
  trade: number[]
}

type EditModalProps = {
  trigger: JSX.Element
  info: TradeTimeEditInfo
  onFinish: (values: { isAlone: boolean; price: number[]; trade: number[] }) => void
}

function flatMinutesToInputs(flat: number[] | undefined): SessionInputRow[] {
  const pairs = groupBy(flat || [], 2)
  if (!pairs.length) {
    return [{ startText: '00:00', endText: '24:00' }]
  }
  return pairs.map((p) => ({
    startText: formatMinutesToHHmm(Number(p[0] ?? 0)),
    endText: formatMinutesToHHmm(Number(p[1] ?? 1440))
  }))
}

function inputsToRanges(rows: readonly SessionInputRow[]): { valid: boolean; ranges: SessionRange[]; flat: number[] } {
  const ranges: SessionRange[] = []
  const flat: number[] = []
  for (const row of rows) {
    const start = parseHHmmToMinutes(row.startText)
    const end = parseHHmmToMinutes(row.endText)
    if (start < 0 || end < 0) {
      return { valid: false, ranges: [], flat: [] }
    }
    ranges.push({ start, end })
    flat.push(start, end)
  }
  return { valid: true, ranges, flat }
}

function EditModal({ trigger, info, onFinish }: EditModalProps) {
  const [isAlone, setIsAlone] = useState(false)
  const [priceRows, setPriceRows] = useState<SessionInputRow[]>([{ startText: '00:00', endText: '24:00' }])
  const [tradeRows, setTradeRows] = useState<SessionInputRow[]>([{ startText: '00:00', endText: '24:00' }])

  const [searchParams] = useSearchParams()
  const params = useParams()
  const symbolName = params.id ? searchParams.get('title')?.split('_').at(-1) : ''

  useEffect(() => {
    setIsAlone(Boolean(info.isAlone))
    setPriceRows(flatMinutesToInputs(info.price))
    setTradeRows(flatMinutesToInputs(info.trade))
  }, [info])

  const updateRow = (
    setter: React.Dispatch<React.SetStateAction<SessionInputRow[]>>,
    idx: number,
    key: 'startText' | 'endText',
    val: string
  ) => {
    setter((prev) => prev.map((row, i) => (i === idx ? { ...row, [key]: val } : row)))
  }

  const addRow = (setter: React.Dispatch<React.SetStateAction<SessionInputRow[]>>, currentLen: number) => {
    if (currentLen >= MAX_SUB_SESSIONS_PER_DAY) {
      message.warning(`每日最多支持 ${MAX_SUB_SESSIONS_PER_DAY} 个子时段`)
      return
    }
    setter((prev) => [...prev, { startText: '00:00', endText: '24:00' }])
  }

  const removeRow = (setter: React.Dispatch<React.SetStateAction<SessionInputRow[]>>, idx: number) => {
    setter((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)))
  }

  return (
    <Modal
      trigger={trigger}
      width={690}
      title={<FormattedMessage id="mt.shezhijiaoyishijianduan" />}
      onFinish={async () => {
        const parsedPrice = inputsToRanges(priceRows)
        if (!parsedPrice.valid) {
          message.error('行情时段格式有误，请使用 HH:mm（如 09:30 - 11:30 或 00:00 - 24:00）')
          return false
        }
        const parsedTrade = isAlone ? inputsToRanges(tradeRows) : parsedPrice
        if (!parsedTrade.valid) {
          message.error('交易时段格式有误，请使用 HH:mm')
          return false
        }
        const validation = validateMultiSessions(parsedPrice.ranges, parsedTrade.ranges)
        if (!validation.valid) {
          message.error(validation.error || '时段设置不合法')
          return false
        }
        onFinish({
          isAlone,
          price: parsedPrice.flat,
          trade: parsedTrade.flat
        })
        return true
      }}
    >
      <div className="text-primary text-base font-semibold pb-2">
        {symbolName ? `${symbolName}：` : ''}
        {info.weekDayName}
      </div>
      <Alert
        type="info"
        showIcon
        className="mb-4"
        message={`最多支持 ${MAX_SUB_SESSIONS_PER_DAY} 个子时段；子时段按顺序递增且不可交叉，总跨度不可超过 24 小时；交易时段必须为行情时段的子集。`}
      />

      <div className="mb-5">
        <div className="text-sm font-semibold text-primary mb-2">
          <FormattedMessage id="mt.baojia" />
          （行情时段）
        </div>
        <div className="space-y-2">
          {priceRows.map((row, idx) => (
            <Space key={idx} align="center">
              <Input
                style={{ width: 120 }}
                value={row.startText}
                placeholder="00:00"
                onChange={(e) => updateRow(setPriceRows, idx, 'startText', e.target.value)}
              />
              <span>-</span>
              <Input
                style={{ width: 120 }}
                value={row.endText}
                placeholder="24:00"
                onChange={(e) => updateRow(setPriceRows, idx, 'endText', e.target.value)}
              />
              {idx === priceRows.length - 1 && priceRows.length < MAX_SUB_SESSIONS_PER_DAY && (
                <Button type="dashed" size="small" icon={<PlusOutlined />} onClick={() => addRow(setPriceRows, priceRows.length)}>
                  添加子时段
                </Button>
              )}
              {priceRows.length > 1 && (
                <Button type="text" danger size="small" icon={<MinusCircleOutlined />} onClick={() => removeRow(setPriceRows, idx)} />
              )}
            </Space>
          ))}
        </div>
      </div>

      <div className="flex items-center pb-4">
        <ProFormSwitch
          fieldProps={{
            checked: isAlone,
            onChange: (checked) => {
              setIsAlone(checked)
              if (!checked) {
                setTradeRows(priceRows)
              }
            }
          }}
        />
        <span className="text-primary text-sm pl-3">
          <FormattedMessage id="mt.qiyongdandujiaoyishiduan" />
          （未启用时按行情时段设置交易时段）
        </span>
      </div>

      {isAlone && (
        <div>
          <div className="text-sm font-semibold text-primary mb-2">
            <FormattedMessage id="mt.jiaoyi" />
            （交易时段，须为行情时段子集）
          </div>
          <div className="space-y-2">
            {tradeRows.map((row, idx) => (
              <Space key={idx} align="center">
                <Input
                  style={{ width: 120 }}
                  value={row.startText}
                  placeholder="09:30"
                  onChange={(e) => updateRow(setTradeRows, idx, 'startText', e.target.value)}
                />
                <span>-</span>
                <Input
                  style={{ width: 120 }}
                  value={row.endText}
                  placeholder="15:00"
                  onChange={(e) => updateRow(setTradeRows, idx, 'endText', e.target.value)}
                />
                {idx === tradeRows.length - 1 && tradeRows.length < MAX_SUB_SESSIONS_PER_DAY && (
                  <Button type="dashed" size="small" icon={<PlusOutlined />} onClick={() => addRow(setTradeRows, tradeRows.length)}>
                    添加子时段
                  </Button>
                )}
                {tradeRows.length > 1 && (
                  <Button type="text" danger size="small" icon={<MinusCircleOutlined />} onClick={() => removeRow(setTradeRows, idx)} />
                )}
              </Space>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}

export default forwardRef(EditModal)
