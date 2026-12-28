import AccountGroupListView from '../comp/AccountGroupListView'
import { getColumns } from './tableConfig'

export default function RealList() {
  return <AccountGroupListView routePrefix="real" defaultRootType="Real" columns={getColumns()} />
}
