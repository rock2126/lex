import PageContainer from '@/components/Admin/PageContainer'
import StandardTable from '@/components/Admin/StandardTable'
import { getDepositOrderListPage } from '@/services/api/payment/deposit'

import { getColumns } from './tableConfig'

export default function List() {
  return (
    <PageContainer pageBgColorMode="gray">
      <StandardTable
        columns={getColumns()}
        csvExport={{
          filename: 'payment-deposits.csv',
          fields: [
            'orderNo',
            'channelOrderNo',
            'createTime',
            'account',
            'tradeAccountId',
            'channelName',
            'channelRevealName',
            'baseOrderAmount',
            'baseHandlingFee',
            'receiptAmount',
            'symbol',
            'exchangeRate',
            'status',
            'updateTime'
          ]
        }}
        // ghost
        action={{
          query: (params) => getDepositOrderListPage(params)
        }}
      />
    </PageContainer>
  )
}
