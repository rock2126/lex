import AccountGroupListView from '../comp/AccountGroupListView'
import { getColumns } from './tableConfig'

export default function DemoList() {
  return <AccountGroupListView routePrefix="demo" defaultRootType="Demo" columns={getColumns()} />
}
