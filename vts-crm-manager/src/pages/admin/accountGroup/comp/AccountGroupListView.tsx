import { EditOutlined, FileTextOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { FormattedMessage } from '@umijs/max'
import { Button, message, Space } from 'antd'
import { useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance, ProColumns } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import { AccountGroupRootType, GroupDirectoryNode } from '@/pages/admin/accountGroup/rules'
import { getAccountGroupPageList, removeAccountGroup } from '@/services/api/tradeCore/accountGroup'
import { push } from '@/utils/navigator'

import BatchEditModal from './BatchEditModal'
import GroupDirectoryTree from './GroupDirectoryTree'
import JsonImportExportModal from './JsonImportExportModal'
import TransferConflictModal from './TransferConflictModal'

type AccountGroupListViewProps = {
  routePrefix: 'demo' | 'real'
  defaultRootType: AccountGroupRootType
  columns: ProColumns<AccountGroup.AccountGroupPageListItem>[]
}

export default function AccountGroupListView({ routePrefix, defaultRootType, columns }: AccountGroupListViewProps) {
  const instanceRef = useRef<Instance | undefined>(undefined)
  const [selectedDir, setSelectedDir] = useState<GroupDirectoryNode | null>(null)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [selectedRows, setSelectedRows] = useState<AccountGroup.AccountGroupPageListItem[]>([])
  const [loadedRows, setLoadedRows] = useState<AccountGroup.AccountGroupPageListItem[]>([])
  const [batchEditOpen, setBatchEditOpen] = useState(false)
  const [jsonModalOpen, setJsonModalOpen] = useState(false)
  const [transferModalOpen, setTransferModalOpen] = useState(false)

  const activeRootType: AccountGroupRootType = selectedDir?.rootType || defaultRootType

  const reloadTable = () => {
    setSelectedRowKeys([])
    setSelectedRows([])
    instanceRef.current?.action?.reload()
  }

  const handleDeleteWithGuard = async (params: { id?: string | number }) => {
    const row = loadedRows.find((r) => String(r.id) === String(params.id))
    if (row && Number(row.accountCount || 0) > 0) {
      message.error('该账户组下存在交易账号，无法删除！')
      return { success: false }
    }
    return removeAccountGroup({ id: params.id })
  }

  return (
    <PageContainer pageBgColorMode="gray">
      <div className="flex gap-4 items-start">
        <div style={{ width: 260, flexShrink: 0 }}>
          <GroupDirectoryTree
            defaultRootType={defaultRootType}
            selectedDirectoryId={selectedDir?.id}
            onSelectDirectory={(node) => {
              setSelectedDir(node)
              setSelectedRowKeys([])
              setSelectedRows([])
            }}
          />
        </div>
        <div style={{ width: 'calc(100% - 276px)', minWidth: 0 }}>
          <StandardTable<AccountGroup.AccountGroupPageListItem, AccountGroup.AccountGroupPageListParams>
            columns={columns}
            showOptionColumn
            getInstance={(inst) => {
              instanceRef.current = inst
            }}
            rowSelection={{
              selectedRowKeys,
              onChange: (keys, rows) => {
                setSelectedRowKeys(keys)
                setSelectedRows(rows)
              }
            }}
            params={{
              rootType: activeRootType,
              directoryId: selectedDir && !selectedDir.isRoot ? selectedDir.id : undefined
            }}
            onEditItem={(record) => {
              push(`/account-group/${routePrefix}/edit/${record.id}`)
            }}
            renderTableHeader={() => (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                <Space wrap>
                  <Button icon={<EditOutlined />} disabled={selectedRows.length === 0} onClick={() => setBatchEditOpen(true)}>
                    批量编辑{selectedRows.length > 0 ? ` (${selectedRows.length})` : ''}
                  </Button>
                  <Button icon={<SafetyCertificateOutlined />} onClick={() => setTransferModalOpen(true)}>
                    转组冲突预检
                  </Button>
                  <Button icon={<FileTextOutlined />} onClick={() => setJsonModalOpen(true)}>
                    JSON 导入 / 导出
                  </Button>
                </Space>
              </div>
            )}
            tableExtraRender={() => (
              <div className="flex gap-3">
                <AddButton href={`/account-group/${routePrefix}/add?rootType=${activeRootType}`}>
                  <FormattedMessage id="mt.xinzengzhanghuzu" />
                </AddButton>
              </div>
            )}
            getOpColumnBeforeItems={(record) => (
              <a
                onClick={() => {
                  push(`/account-group/${routePrefix}/clone?id=${record.id}`)
                }}
                className="!text-primary text-sm font-medium mr-6"
              >
                <FormattedMessage id="mt.kelong" />
              </a>
            )}
            action={{
              query: async (params) => {
                const isSimulate = activeRootType === 'Demo' ? true : activeRootType === 'Real' ? false : routePrefix === 'demo'
                const res = await getAccountGroupPageList({
                  ...params,
                  isSimulate,
                  rootType: activeRootType
                })
                setLoadedRows(res?.data?.records || [])
                return res
              },
              del: handleDeleteWithGuard
            }}
          />
        </div>
      </div>

      <BatchEditModal open={batchEditOpen} selectedRows={selectedRows} onClose={() => setBatchEditOpen(false)} onSuccess={reloadTable} />

      <TransferConflictModal
        open={transferModalOpen}
        targetGroup={selectedRows[0] || loadedRows[0]}
        onClose={() => setTransferModalOpen(false)}
      />

      <JsonImportExportModal
        open={jsonModalOpen}
        rows={selectedRows.length > 0 ? selectedRows : loadedRows}
        defaultRootType={activeRootType}
        onClose={() => setJsonModalOpen(false)}
        onSuccess={reloadTable}
      />
    </PageContainer>
  )
}
