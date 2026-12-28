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

export const getColumns = (
  symbolOptions: SymbolOption[],
  onSearchPrice: (value: string) => void,
  zh = true
): ProColumns<QuoteSource.KlineListItem>[] => {
  const t = (zhText: string, enText: string) => (zh ? zhText : enText)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [searchValue, setSearchValue] = useState('')

  const klineTypeEnum = {
    '1sec': { text: 'S1' },
    ...getEnum().Enum.KlineType
  }

  return [
    {
      title: <FormattedMessage id="mt.shijian" />,
      dataIndex: 'klineTime',
      hideInSearch: true,
      colSize: 0.9,
      fixed: 'left',
      width: 195,
      renderText: (_text, record) => dayjs(record.klineTime).format('YYYY-MM-DD HH:mm:ss')
    },
    {
      title: <FormattedMessage id="mt.kaipan" />,
      dataIndex: 'open',
      hideInSearch: true,
      width: 120,
      render: (text) => highlightText(String(text || ''), searchValue)
    },
    {
      title: <FormattedMessage id="mt.zuigao" />,
      dataIndex: 'high',
      hideInSearch: true,
      width: 120,
      render: (text) => highlightText(String(text || ''), searchValue)
    },
    {
      title: <FormattedMessage id="mt.zuidi" />,
      dataIndex: 'low',
      hideInSearch: true,
      width: 120,
      render: (text) => highlightText(String(text || ''), searchValue)
    },
    {
      title: <FormattedMessage id="mt.shoupan" />,
      dataIndex: 'close',
      hideInSearch: true,
      width: 120,
      render: (text) => highlightText(String(text || ''), searchValue)
    },
    {
      title: t('Tick 量', 'Tick Vol'),
      dataIndex: 'tickVolume',
      hideInSearch: true,
      width: 100,
      renderText: (_text, record) => String(record.tickVolume ?? '0')
    },
    {
      title: t('成交量', 'Volume'),
      dataIndex: 'volume',
      hideInSearch: true,
      width: 100,
      renderText: (_text, record) => String(record.volume ?? '0')
    },
    {
      title: t('成交额', 'Turnover'),
      dataIndex: 'turnover',
      hideInSearch: true,
      width: 110,
      renderText: (_text, record) => String(record.turnover ?? '0')
    },

    // Search form items
    {
      dataIndex: 'time',
      valueType: 'dateTimeRange',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        format: 'YYYY-MM-DD HH:mm:ss',
        allowClear: false,
        className: '!w-[350px]',
        placeholder: [getIntl().formatMessage({ id: 'mt.kaishishijian' }), getIntl().formatMessage({ id: 'mt.jieshushijian' })],
        disabledDate: diabledAntdDate,
        disabledTime: disabledAntdTime,
        onOpenChange: (open: boolean) => setCalendarOpen(open),
        open: calendarOpen,
        key: calendarOpen ? 'open' : 'closed'
      },
      colSize: 0.9
    },
    {
      dataIndex: 'klineType',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: klineTypeEnum,
      fieldProps: {
        allowClear: false,
        className: '!w-[150px]',
        placeholder: getIntl().formatMessage({ id: 'mt.kxianleixing' })
      },
      initialValue: '1min',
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
          onSearchPrice(e.target.value)
          setSearchValue(e.target.value)
        }
      },
      colSize: 0.9
    }
  ]
}
