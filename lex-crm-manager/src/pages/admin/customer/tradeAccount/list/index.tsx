import { FilterOutlined } from '@ant-design/icons'
import { FormattedMessage, useAccess, useIntl, useSearchParams } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Button, Dropdown, type MenuProps, message as antdMessage, Modal, Segmented, Select, Space, Tag, Tooltip } from 'antd'
import { useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { IconFontButton } from '@/components/Base/Button'
import { getClientCapabilities } from '@/services/api/crm/closure'
import { batchUpdateAccounts, getAccountPageList } from '@/services/api/tradeCore/account'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import { message } from '@/utils/message'
import { push } from '@/utils/navigator'

import ClosureButton from '../../ClosureAction'
import {
  ADVANCED_FILTER_CRITERIA,
  type AdvancedFilterGroup,
  evaluateAccountAdvancedFilter,
  isAccountMarginCall,
  loadFilterPresetsFromStorage,
  resolveAccountType,
  type SavedFilterPreset,
  saveFilterPresetsToStorage,
  validateBatchAccountAction
} from '../../parityUtils'
import { useAccountLabels } from '../labels'
import OpenAccount from './AddOrEditModalForm'
import AdvancedFilterModal from './AdvancedFilterModal'
import { BatchBalanceModal, BatchCloseModal, BatchEditModal } from './BatchActionModals'
import PrePayModal from './PrePayModal'
import { useColumns } from './tableConfig'

type Row = Account.AccountPageListItem
type Query = Account.AccountPageListParams & API.PageParams
type AccountTabCategory = 'all' | 'flat' | 'online' | 'stoppedOut' | 'marginCall'

export default function List() {
  const instance = useRef<Instance>()
  const [searchParams, setSearchParams] = useSearchParams()
  const intl = useIntl()
  const { data: rights } = useRequest(getClientCapabilities)
  const capabilities = rights?.success ? rights.data : undefined
  const text = useAccountLabels()
  const canEdit = useAccess().canAction('customer:account:edit')
  const [category, setCategory] = useState<AccountTabCategory>('all')
  const [selected, setSelected] = useState<Row[]>([])
  const [saving, setSaving] = useState(false)
  const [presets, setPresets] = useState<SavedFilterPreset[]>(() => loadFilterPresetsFromStorage())
  const [activePresetId, setActivePresetId] = useState<string | null>(null)
  const [activeFilterGroups, setActiveFilterGroups] = useState<AdvancedFilterGroup[]>([])
  const [filterModalOpen, setFilterModalOpen] = useState(false)
  const [batchEditOpen, setBatchEditOpen] = useState(false)
  const [batchBalanceOpen, setBatchBalanceOpen] = useState(false)
  const [batchCloseOpen, setBatchCloseOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; record: Row } | null>(null)

  const { data } = useRequest(() => getAccountGroupPageList({ current: 1, size: 999 }))
  const groups = useMemo(() => data?.data?.records || [], [data?.data?.records])
  const columns = useColumns(groups, canEdit, category === 'stoppedOut')

  const reload = () => {
    setSelected([])
    instance.current?.action?.reload()
  }

  const handlePresetsChange = (next: SavedFilterPreset[]) => {
    setPresets(next)
    saveFilterPresetsToStorage(next)
  }

  const handleSelectPresetDropdown = (val: string) => {
    if (val === '__new__') {
      setFilterModalOpen(true)
      return
    }
    if (val === '__default__') {
      setActivePresetId(null)
      setActiveFilterGroups([])
      reload()
      return
    }
    const found = presets.find((p) => p.id === val)
    if (found) {
      setActivePresetId(found.id)
      setActiveFilterGroups(found.groups)
      reload()
    }
  }

  function handleBatchStatus(action: 'ENABLE' | 'DISABLE') {
    const check = validateBatchAccountAction(selected, action)
    if (!check.allowed) {
      antdMessage.error(check.error || text('mixed'))
      return
    }
    const actionLabel = action === 'ENABLE' ? intl.formatMessage({ id: 'mt.qiyong' }) : intl.formatMessage({ id: 'mt.jinyong' })
    Modal.confirm({
      title: action === 'DISABLE' ? text('disable') : `确认批量${actionLabel}以下交易账户？`,
      content: check.actionableIds.map((id) => '#' + id).join(', '),
      async onOk() {
        setSaving(true)
        try {
          const result = await batchUpdateAccounts(check.actionableIds, { status: action === 'ENABLE' ? 'ENABLE' : 'DISABLED' })
          if (result.failed.length === 0) {
            message.info(`${actionLabel} ${result.succeeded.length} / ${check.actionableIds.length}`)
          } else {
            antdMessage.error(`部分失败：成功 ${result.succeeded.length}，失败 ${result.failed.length}（${result.failed[0]?.reason}）`)
          }
        } finally {
          setSaving(false)
          reload()
        }
      }
    })
  }

  const buildRowContextMenu = (row: Row): MenuProps['items'] => [
    {
      key: 'detail',
      label: intl.formatMessage({ id: 'common.bianji' }),
      onClick: () => push('/customer/account/edit/' + row.id)
    },
    {
      key: 'balance',
      label: intl.formatMessage({ id: 'mt.jieyu' }),
      onClick: () => push('/customer/account/edit/' + row.id + '?key=Balance')
    },
    {
      key: 'security',
      label: text('security'),
      onClick: () => push('/customer/account/edit/' + row.id + '?key=Security')
    },
    {
      key: 'exposure',
      label: text('exposure'),
      onClick: () => push('/customer/account/edit/' + row.id + '?key=Exposure')
    },
    { type: 'divider' },
    {
      key: 'toggle',
      label: row.status === 'ENABLE' ? intl.formatMessage({ id: 'mt.jinyong' }) : intl.formatMessage({ id: 'mt.qiyong' }),
      disabled: !canEdit || row.status === 'EXPIRED' || row.status === 'CLOSED',
      onClick: () => {
        const nextStatus = row.status === 'ENABLE' ? 'DISABLED' : 'ENABLE'
        Modal.confirm({
          title: nextStatus === 'DISABLED' ? text('disable') : `确认启用 #${row.id}？`,
          content: '#' + row.id,
          async onOk() {
            const res = await batchUpdateAccounts([row.id], { status: nextStatus })
            if (res.succeeded.length === 1) {
              message.info(intl.formatMessage({ id: 'common.opSuccess' }))
              reload()
            } else {
              antdMessage.error(res.failed[0]?.reason || intl.formatMessage({ id: 'common.opFailed' }))
            }
          }
        })
      }
    },
    {
      key: 'copyId',
      label: `复制账户 ID (${row.id})`,
      onClick: () => {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(String(row.id)).then(() => message.info(intl.formatMessage({ id: 'common.opSuccess' })))
        }
      }
    },
    { key: 'refresh', label: intl.formatMessage({ id: 'common.refresh' }), onClick: reload }
  ]

  return (
    <PageContainer pageBgColorMode="gray">
      <div onClick={() => setContextMenu(null)}>
        <StandardTable<Row, Query>
          columns={columns}
          csvExport={{
            filename: 'trading-accounts.csv',
            fields: [
              'id',
              'userAccount',
              'accountType',
              'status',
              'groupName',
              'money',
              'currencyUnit',
              'totalProfitLoss',
              'marginLevel',
              'createTime',
              'lastTradeTime',
              'lastVisitedTime'
            ]
          }}
          hideOptions={false}
          options={{ setting: true, density: true, reload: true }}
          columnsState={{
            persistenceKey: 'lex.crm.accounts.columns',
            persistenceType: 'localStorage',
            defaultValue: {
              id: { show: true, disable: true },
              leverage: { show: false },
              swap: { show: false },
              commission: { show: false },
              lastLoginIp: { show: false }
            }
          }}
          getInstance={(value) => (instance.current = value)}
          form={{
            labelWidth: 'auto',
            initialValues: {
              keyword: searchParams.get('userAccount') || undefined,
              accountIds: searchParams.get('tradeAccountId') || undefined
            }
          }}
          params={{
            noPositions: category === 'flat' ? true : undefined,
            stoppedOut: category === 'stoppedOut' ? true : undefined,
            online: category === 'online' ? true : undefined,
            marginCall: category === 'marginCall' ? true : undefined
          }}
          onRow={(record) => ({
            onContextMenu: (event) => {
              event.preventDefault()
              setContextMenu({ x: event.clientX, y: event.clientY, record })
            }
          })}
          action={{
            query: ({ pageSize, ...params }) =>
              getAccountPageList({
                ...params,
                size: pageSize,
                accountIds: params.accountIds?.replace(/\s/g, '') || undefined
              })
          }}
          adapter={(accounts: Row[]) =>
            accounts
              .filter((row) => {
                if (category === 'online' && row.online === false) return false
                if (category === 'marginCall' && !isAccountMarginCall(row)) return false
                return !activeFilterGroups.length || evaluateAccountAdvancedFilter(row, activeFilterGroups)
              })
              .map((row) => ({ ...row, accountType: resolveAccountType(row) }))
          }
          onReset={() => {
            setSearchParams({})
            setActivePresetId(null)
            setActiveFilterGroups([])
          }}
          beforeSearchSubmit={() => setSelected([])}
          onChange={() => setSelected([])}
          rowSelection={
            canEdit
              ? {
                  selectedRowKeys: selected.map((row) => row.id),
                  onChange: (_, rows) => setSelected(rows),
                  getCheckboxProps: (row) => ({ disabled: saving || row.status === 'CLOSED' })
                }
              : false
          }
          tableExtraRender={() => (
            <Space direction="vertical" style={{ width: '100%' }} size={8}>
              <Space wrap>
                <Segmented<AccountTabCategory>
                  value={category}
                  options={[
                    { value: 'all', label: intl.formatMessage({ id: 'mt.quanbu' }) },
                    { value: 'flat', label: text('flat') },
                    { value: 'online', label: text('online') },
                    { value: 'stoppedOut', label: text('liquidated') },
                    { value: 'marginCall', label: text('marginCall') }
                  ]}
                  onChange={(value) => {
                    setSelected([])
                    setCategory(value)
                  }}
                />
                <Select
                  style={{ width: 190 }}
                  value={activePresetId || '__default__'}
                  onChange={handleSelectPresetDropdown}
                  options={[
                    { label: text('defaultFilter'), value: '__default__' },
                    ...presets.map((p) => ({ label: p.name, value: p.id })),
                    { label: `+ ${text('advancedFilter')}`, value: '__new__' }
                  ]}
                />
                <Button icon={<FilterOutlined />} onClick={() => setFilterModalOpen(true)}>
                  {text('advancedFilter')}
                  {activeFilterGroups.length > 0 ? ` (${activeFilterGroups.length})` : ''}
                </Button>
                {capabilities?.openAccounts && <OpenAccount reload={reload} />}
                {canEdit && (
                  <>
                    <Button disabled={!selected.length} loading={saving} onClick={() => handleBatchStatus('ENABLE')}>
                      {text('batchEnable')} ({selected.length})
                    </Button>
                    <Button danger disabled={!selected.length} loading={saving} onClick={() => handleBatchStatus('DISABLE')}>
                      <FormattedMessage id="mt.jinyong" /> ({selected.length})
                    </Button>
                    <Button disabled={!selected.length} onClick={() => setBatchEditOpen(true)}>
                      {text('batchEdit')} ({selected.length})
                    </Button>
                    <Button disabled={!selected.length} onClick={() => setBatchBalanceOpen(true)}>
                      {text('batchBalance')} ({selected.length})
                    </Button>
                    {capabilities?.closeAccounts && (
                      <Button danger disabled={!selected.length} onClick={() => setBatchCloseOpen(true)}>
                        {text('batchClose')} ({selected.length})
                      </Button>
                    )}
                  </>
                )}
                <PrePayModal
                  trigger={
                    <IconFontButton icon="minganzhanghuzhuizong">
                      <FormattedMessage id="mt.zuijiayufukuanzhanghulibiao" />
                    </IconFontButton>
                  }
                />
              </Space>

              {activeFilterGroups.length > 0 && (
                <Space wrap size={6}>
                  {activeFilterGroups.map((group) => {
                    const meta = ADVANCED_FILTER_CRITERIA.find((c) => c.field === group.field)
                    const tooltipText = [group.primary, ...group.subConditions]
                      .map((c) => `${c.operator} ${c.value}${c.valueTo ? ` ~ ${c.valueTo}` : ''}`)
                      .join(' OR ')
                    return (
                      <Tooltip key={group.field} title={tooltipText}>
                        <Tag
                          color="blue"
                          closable
                          onClose={() => {
                            setActiveFilterGroups((prev) => prev.filter((g) => g.field !== group.field))
                            reload()
                          }}
                        >
                          {meta?.labelZh || group.field}: {group.primary.operator} {group.primary.value}
                          {group.subConditions.length > 0 ? ` (+${group.subConditions.length} OR)` : ''}
                        </Tag>
                      </Tooltip>
                    )
                  })}
                </Space>
              )}
            </Space>
          )}
          showOptionColumn={canEdit}
          hiddenDeleteBtn
          opColumnWidth={180}
          renderOptionColumn={(row: Row) => (
            <Space>
              <a onClick={() => push('/customer/account/edit/' + row.id)}>
                <FormattedMessage id="common.bianji" />
              </a>
              {capabilities?.closeAccounts && <ClosureButton account={row} reload={reload} />}
            </Space>
          )}
        />
      </div>

      {contextMenu && (
        <Dropdown
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) setContextMenu(null)
          }}
          menu={{
            items: buildRowContextMenu(contextMenu.record),
            onClick: () => setContextMenu(null)
          }}
        >
          <div style={{ position: 'fixed', left: contextMenu.x, top: contextMenu.y, width: 1, height: 1, zIndex: 1050 }} />
        </Dropdown>
      )}

      <AdvancedFilterModal
        open={filterModalOpen}
        presets={presets}
        activePresetId={activePresetId}
        activeGroups={activeFilterGroups}
        onClose={() => setFilterModalOpen(false)}
        onPresetsChange={handlePresetsChange}
        onApply={(nextGroups, nextPresetId) => {
          setActiveFilterGroups(nextGroups)
          setActivePresetId(nextPresetId)
          reload()
        }}
      />

      <BatchEditModal open={batchEditOpen} accounts={selected} groups={groups} onClose={() => setBatchEditOpen(false)} onDone={reload} />

      <BatchBalanceModal open={batchBalanceOpen} accounts={selected} onClose={() => setBatchBalanceOpen(false)} onDone={reload} />

      <BatchCloseModal open={batchCloseOpen} accounts={selected} onClose={() => setBatchCloseOpen(false)} onDone={reload} />
    </PageContainer>
  )
}
