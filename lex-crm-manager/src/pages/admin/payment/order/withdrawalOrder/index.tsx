import PageContainer from '@/components/Admin/PageContainer'
import StandardTable from '@/components/Admin/StandardTable'
import { getWithdrawalOrderPageList } from '@/services/api/payment/withdraw'

import { getColumns } from './tableConfig'

export default function List() {
  return (
    <PageContainer pageBgColorMode="gray">
      <StandardTable
        columns={getColumns()}
        csvExport={{
          filename: 'payment-withdrawals.csv',
          fields: [
            'orderNo',
            'channelOrderNo',
            'createTime',
            'account',
            'tradeAccountId',
            'channelName',
            'orderAmount',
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
          query: (params) => getWithdrawalOrderPageList(params)
        }}
      />
    </PageContainer>
  )
}
