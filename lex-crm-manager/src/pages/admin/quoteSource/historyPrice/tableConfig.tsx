import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, getIntl } from '@umijs/max'
import dayjs from 'dayjs'
import { useState } from 'react'

import { getEnum, optionsToEnum } from '@/constants/enum'
import { diabledAntdDate, disabledAntdTime } from '@/utils/date'
import { highlightText } from '@/utils/highlight'

type SymbolOption = {
  label: string
  value: string
}

export const useTickColumns = (
  symbolOptions: SymbolOption[],
  onSearchPrice: (value: string) => void,
  onChangeStatus: (value: string) => void,
  zh = true
): ProColumns<QuoteSource.SymbolPriceItem>[] => {
  const t = (zhText: string, enText: string) => (zh ? zhText : enText)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [searchValue, setSearchValue] = useState('')

  return [
    {
      title: <FormattedMessage id="mt.baojiashijian" />,
      dataIndex: 'timestamp',
      hideInSearch: true,
      colSize: 0.9,
      fixed: 'left',
      width: 195,
      renderText: (_text, record) => dayjs(record.timestamp).format('YYYY-MM-DD HH:mm:ss.SSS')
    },
    {
      title: <FormattedMessage id="mt.jiaoyipinzhong" />,
      dataIndex: 'symbol',
      hideInSearch: true,
      width: 150,
      renderText: (_text, record) => (record.quoteSourceCode ? `${record.quoteSourceCode}-${record.symbol}` : record.symbol)
    },
    {
      title: t('最新价 (Last)', 'Last'),
      dataIndex: 'last',
      hideInSearch: true,
      width: 120,
      render: (_dom, record) => highlightText(String(record.last ?? record.bid ?? ''), searchValue)
    },
    {
      title: <FormattedMessage id="mt.maijia1" />,
      dataIndex: 'ask',
      hideInSearch: true,
      width: 120,
      render: (text) => highlightText(String(text || ''), searchValue)
    },
    {
      title: <FormattedMessage id="mt.maijia2" />,
      dataIndex: 'bid',
      hideInSearch: true,
      width: 120,
      render: (text) => highlightText(String(text || ''), searchValue)
    },
    {
      title: t('成交量 / 成交额', 'Vol / Turnover'),
      dataIndex: 'volume',
      hideInSearch: true,
      width: 140,
      renderText: (_text, record) => `${record.volume ?? '0'} / ${record.turnover ?? '0'}`
    },
    {
      title: t('方向', 'Dir'),
      dataIndex: 'direction',
      hideInSearch: true,
      width: 90,
      renderText: (_text, record) => {
        if (record.direction === 0) return t('主买', 'Buy')
        if (record.direction === 1) return t('主卖', 'Sell')
        return t('中性', 'Neutral')
      }
    },
    {
      title: <FormattedMessage id="mt.zhuangtai" />,
      dataIndex: 'status',
      hideInSearch: true,
      valueEnum: getEnum().Enum.KlineHistoryPriceStatus,
      width: 110
    },
    {
      title: <FormattedMessage id="mt.hangqingyuanshijian" />,
      dataIndex: 'sourceTimestamp',
      hideInSearch: true,
      width: 195,
      align: 'right',
      renderText: (_text, record) => (record.sourceTimestamp ? dayjs(record.sourceTimestamp).format('YYYY-MM-DD HH:mm:ss.SSS') : '--')
    },

    // Search form items
    {
      dataIndex: 'queryTime',
      valueType: 'dateTime',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        format: 'YYYY-MM-DD HH:mm:ss',
        allowClear: false,
        className: '!w-[230px]',
        placeholder: getIntl().formatMessage({ id: 'mt.xuanzeshijian' }),
        disabledDate: diabledAntdDate,
        disabledTime: disabledAntdTime,
        onOpenChange: (open: boolean) => setCalendarOpen(open),
        open: calendarOpen,
        key: calendarOpen ? 'open' : 'closed'
      },
      colSize: 0.9
    },
    {
      dataIndex: 'symbol',
      hideInSearch: false,
      hideInTable: true,
      valueType: 'select',
      valueEnum: optionsToEnum(symbolOptions),
      fieldProps: {
        allowClear: false,
        showSearch: true,
        className: '!w-[180px]',
        placeholder: getIntl().formatMessage({ id: 'mt.jiaoyidui' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'price',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[180px]',
        placeholder: getIntl().formatMessage({ id: 'mt.bendisousuojiage' }),
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
          setSearchValue(e.target.value)
          onSearchPrice(e.target.value)
        }
      },
      colSize: 0.9
    },
    {
      dataIndex: 'status',
      hideInSearch: false,
      hideInTable: true,
      valueType: 'select',
      valueEnum: getEnum().Enum.KlineHistoryPriceStatus,
      fieldProps: {
        allowClear: true,
        className: '!w-[160px]',
        placeholder: getIntl().formatMessage({ id: 'mt.bendiguolvzhuangtai' }),
        onChange: (value: string) => onChangeStatus(value || '')
      },
      colSize: 0.9
    }
  ]
}
