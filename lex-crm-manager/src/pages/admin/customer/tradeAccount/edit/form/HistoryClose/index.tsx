import { FormattedMessage, useParams } from '@umijs/max'
import { forwardRef, useEffect, useRef } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { dealDetailPath } from '@/pages/admin/order/model'
import { currencyScale } from '@/pages/admin/order/tradeDisplay'
import { getTradeRecordsPage } from '@/services/api/tradeCore/order'
import { push } from '@/utils/navigator'

import { getColumns } from './tableConfig'

type Params = API.PageParams

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: any, allFields: any) => void
  onValuesChange?: (values: any) => void
  initialValues?: Account.AccountPageListItem
  active?: boolean
}

export default forwardRef(({ style, onFieldsChange, onValuesChange, initialValues, active }: IProps, ref) => {
  const query = useParams()
  const tableRef = useRef<Instance>(null)

  useEffect(() => {
    if (active) {
      tableRef?.current?.action?.reload()
    }
  }, [active])

  return (
    <StandardTable
      columns={getColumns(currencyScale(initialValues))}
      ghost
      searchFormBgColor="#fff"
      action={{
        query: (params) => getTradeRecordsPage({ ...params, accountId: query.id })
      }}
      opColumnWidth={80}
      showOptionColumn
      renderOptionColumn={(record: Order.TradeRecordsPageListItem) => {
        const path = dealDetailPath(record)
        if (!path) return '--'
        return (
          <a className="!text-primary font-medium text-sm cursor-pointer" onClick={() => push(path)}>
            <FormattedMessage id="common.chakan" />
          </a>
        )
      }}
      ref={tableRef}
    />
  )
})
