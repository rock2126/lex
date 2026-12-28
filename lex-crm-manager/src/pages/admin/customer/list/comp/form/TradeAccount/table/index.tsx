import { useAccess } from '@umijs/max'
import { useEffect, useMemo } from 'react'

import StandardTable from '@/components/Admin/StandardTable'
import { sortClientAccounts } from '@/pages/admin/customer/parityUtils'

import { getColumns } from './tableConfig'

type Props = {
  getTotal?: (total: number) => void
  initialValues?: Customer.ListItem
}

export default function Table({ getTotal, initialValues }: Props) {
  const access = useAccess()
  const accounts = useMemo(() => sortClientAccounts(initialValues?.accountList || []), [initialValues?.accountList])
  useEffect(() => {
    getTotal?.(accounts.length)
  }, [accounts.length, getTotal])
  return (
    <StandardTable<User.AccountItem>
      columns={getColumns(access.canAction('customer:account:edit'))}
      hideSearch
      pagination={false}
      dataSource={accounts}
    />
  )
}
