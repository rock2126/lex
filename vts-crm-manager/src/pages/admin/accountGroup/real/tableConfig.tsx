import { ProColumns } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'

import { getEnum } from '@/constants/enum'
import { ALL_CURRENCIES } from '@/pages/admin/accountGroup/rules'

export const getColumns = (): ProColumns<AccountGroup.AccountGroupPageListItem>[] => {
  const intl = useIntl()
  return [
    {
      title: <FormattedMessage id="mt.zubie" />,
      dataIndex: 'groupCode',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: { placeholder: '' },
      formItemProps: { label: '' },
      fixed: 'left',
      width: 120
    },
    {
      title: <FormattedMessage id="mt.mingcheng" />,
      dataIndex: 'groupName',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: { placeholder: '' },
      formItemProps: { label: '' },
      width: 120
    },
    {
      title: <FormattedMessage id="common.type" />,
      dataIndex: 'orderMode',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: { placeholder: '' },
      valueEnum: getEnum().Enum.OrderMode,
      formItemProps: { label: '' },
      width: 100
    },
    {
      title: '保证金 (预警/强平)',
      dataIndex: 'marginRatio',
      hideInSearch: true,
      width: 140,
      renderText(_text, record) {
        const mc = record.addAdvanceCharge ?? '--'
        const so = record.compelCloseRatio ?? '--'
        const unit = record.marginLevelMode === 'EQUITY' ? '$' : '%'
        return `${mc}${unit} / ${so}${unit}`
      }
    },
    {
      title: <FormattedMessage id="mt.huobi" />,
      dataIndex: 'currencyUnit',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: { placeholder: '' },
      formItemProps: { label: '' },
      width: 100
    },
    {
      title: <FormattedMessage id="mt.beizhu" />,
      dataIndex: 'remark',
      hideInSearch: true,
      ellipsis: true,
      fieldProps: { placeholder: '' },
      formItemProps: { label: '' },
      width: 150
    },
    {
      dataIndex: 'orderMode',
      filters: true,
      onFilter: true,
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      valueEnum: getEnum().Enum.OrderMode,
      fieldProps: {
        showSearch: true,
        className: '!w-[180px]',
        placeholder: <FormattedMessage id="mt.selectType" />
      },
      colSize: 0.9
    },
    {
      dataIndex: 'currencyUnit',
      valueType: 'select',
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        showSearch: true,
        className: '!w-[180px]',
        placeholder: '筛选币种（含 6 种分币）',
        options: ALL_CURRENCIES.map((c) => ({ label: c.label, value: c.code }))
      },
      colSize: 0.9
    },
    {
      dataIndex: 'groupName',
      hideInTable: true,
      hideInSearch: false,
      formItemProps: { label: '' },
      fieldProps: {
        className: '!w-[180px]',
        placeholder: intl.formatMessage({ id: 'mt.sousuomingcheng' })
      },
      colSize: 0.9
    }
  ]
}
