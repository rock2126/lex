import { DownOutlined, EyeInvisibleOutlined, EyeOutlined, TagsOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import {
  Button,
  Dropdown,
  type MenuProps,
  message as antdMessage,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Typography,
  Upload
} from 'antd'
import { saveAs } from 'file-saver'
import { useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import AddOrEditModalForm from '@/pages/admin/customer/tradeAccount/list/AddOrEditModalForm'
import { getClientCapabilities } from '@/services/api/crm/closure'
import { getClientList, updateClient } from '@/services/api/crm/customer'
import { message } from '@/utils/message'

import ClosureButton from '../ClosureAction'
import Insights from '../insights'
import { canOpenTradeAccountForClient, exportClientsToCsv, maskEmail, maskIp, maskPhone } from '../parityUtils'
import ModalForm from './comp/ModalForm'
import { useClientLabel, useTagOptions } from './labels'
import { exportRows, importDraft } from './profile'
import { useColumns } from './tableConfig'

export default function List() {
  const intl = useIntl()
  const { data: rights } = useRequest(getClientCapabilities)
  const capabilities = rights?.success ? rights.data : undefined
  const label = useClientLabel()
  const tagOptions = useTagOptions()
  const [masked, setMasked] = useState(true)
  const [tabActiveKey, setTabActiveKey] = useState('Overview')
  const [total, setTotal] = useState(0)
  const instanceRef = useRef<Instance>()
  const modalRef = useRef<{ show: () => void }>(null)
  const [modalInfo, setModalInfo] = useState<Customer.ListItem>({})
  const [draft, setDraft] = useState<Customer.AddOrUpdateParams>()
  const [selected, setSelected] = useState<Customer.ListItem[]>([])
  const [tagModalClient, setTagModalClient] = useState<Customer.ListItem | null>(null)
  const [editingTags, setEditingTags] = useState<string[]>([])
  const [savingTags, setSavingTags] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; record: Customer.ListItem } | null>(null)

  const reload = () => {
    setSelected([])
    instanceRef.current?.action?.reload()
  }

  const open = (record: Customer.ListItem, tab: string, profile?: Customer.AddOrUpdateParams) => {
    setDraft(profile)
    setModalInfo(record)
    setTabActiveKey(tab)
    modalRef.current?.show()
  }

  const columns = useColumns(open, masked)

  const exportSelectedJson = () => {
    const rows = exportRows(selected).map((item) =>
      masked
        ? {
            ...item,
            phone: maskPhone(item.phone),
            email: maskEmail(item.email),
            lastLoginIp: maskIp(item.lastLoginIp)
          }
        : item
    )
    const json = JSON.stringify(rows, null, 2)
    saveAs(new Blob([json], { type: 'application/json;charset=utf-8' }), 'clients.json')
  }

  const exportSelectedCsv = () => {
    const csv = exportClientsToCsv(selected, { masked })
    saveAs(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'clients.csv')
  }

  const handleToggleClientStatus = async (record: Customer.ListItem) => {
    if (!record.id) return
    const enabled = record.userInfo?.status === 1
    const res = await updateClient({ id: record.id, status: enabled ? 'DISABLED' : 'ENABLE' })
    if (res?.success) {
      message.info(intl.formatMessage({ id: 'common.opSuccess' }))
      reload()
    } else {
      antdMessage.error(res?.msg || intl.formatMessage({ id: 'common.opFailed' }))
    }
  }

  const openTagEditor = (record: Customer.ListItem) => {
    setTagModalClient(record)
    setEditingTags(record.profile?.tags || [])
  }

  const saveClientTags = async () => {
    if (!tagModalClient?.id) return
    setSavingTags(true)
    try {
      const res = await updateClient({
        id: tagModalClient.id,
        profile: {
          ...tagModalClient.profile,
          tags: editingTags.map((t) => t.trim()).filter(Boolean)
        }
      })
      if (res?.success) {
        message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
        setTagModalClient(null)
        reload()
      } else {
        antdMessage.error(res?.msg || intl.formatMessage({ id: 'common.opFailed' }))
      }
    } finally {
      setSavingTags(false)
    }
  }

  const exportMenuItems: MenuProps['items'] = [
    { key: 'csv', label: label('exportCsv'), onClick: exportSelectedCsv },
    { key: 'json', label: label('exportJson'), onClick: exportSelectedJson }
  ]

  const buildContextMenuItems = (record: Customer.ListItem): MenuProps['items'] => {
    const enabled = record.userInfo?.status === 1
    const openCheck = canOpenTradeAccountForClient(record)
    return [
      { key: 'detail', label: label('clientDetail'), onClick: () => open(record, 'Overview') },
      { key: 'add', label: intl.formatMessage({ id: 'mt.xinzhengkehu' }), onClick: () => open({}, 'AccountInfo') },
      { type: 'divider' },
      {
        key: 'toggleStatus',
        label: intl.formatMessage({ id: enabled ? 'mt.jinyong' : 'mt.qiyong' }),
        disabled: !capabilities?.manageClients || !!record.closureId,
        onClick: () => {
          Modal.confirm({
            title: intl.formatMessage({ id: enabled ? 'mt.jinyong' : 'mt.qiyong' }) + ' #' + record.id + '?',
            content: enabled ? label('disable') : undefined,
            onOk: () => handleToggleClientStatus(record)
          })
        }
      },
      {
        key: 'tags',
        label: label('manageTags'),
        icon: <TagsOutlined />,
        onClick: () => openTagEditor(record)
      },
      {
        key: 'accounts',
        label: openCheck.allowed
          ? intl.formatMessage({ id: 'mt.jiaoyizhanghu' })
          : `${intl.formatMessage({ id: 'mt.jiaoyizhanghu' })} (${openCheck.reason || ''})`,
        onClick: () => open(record, 'TradeAccount')
      },
      { type: 'divider' },
      {
        key: 'copyId',
        label: label('copyClientId'),
        onClick: () => {
          if (record.id && navigator.clipboard) {
            navigator.clipboard.writeText(String(record.id)).then(() => message.info(intl.formatMessage({ id: 'common.opSuccess' })))
          }
        }
      },
      { key: 'refresh', label: intl.formatMessage({ id: 'common.refresh' }), onClick: reload }
    ]
  }

  return (
    <PageContainer
      subTitle={
        <div>
          <FormattedMessage id="mt.kehushuliang" />：{total}
        </div>
      }
      pageBgColorMode="gray"
    >
      <div onClick={() => setContextMenu(null)}>
        <StandardTable
          columns={columns}
          csvExport={{ filename: 'clients-filtered.csv', serialize: (rows) => exportClientsToCsv(rows, { masked }) }}
          hideOptions={false}
          options={{ reload: true, setting: true, density: false, fullScreen: false }}
          columnsState={{ persistenceKey: 'crm.customer.list.columns.v1', persistenceType: 'localStorage' }}
          rowSelection={{
            preserveSelectedRowKeys: true,
            selectedRowKeys: selected.map((row) => row.id!),
            onChange: (_, rows) => setSelected(rows)
          }}
          onRow={(record) => ({
            onContextMenu: (event) => {
              event.preventDefault()
              setContextMenu({ x: event.clientX, y: event.clientY, record })
            }
          })}
          tableExtraRender={() => (
            <Space wrap>
              <Insights />
              <AddButton onClick={() => open({}, 'AccountInfo')}>
                <FormattedMessage id="mt.xinzhengkehu" />
              </AddButton>
              <Upload
                showUploadList={false}
                accept=".json"
                beforeUpload={async (file) => {
                  const client =
                    file.size <= 1024 * 1024
                      ? await file
                          .text()
                          .then(importDraft)
                          .catch(() => undefined)
                      : undefined
                  if (client) open({}, 'AccountInfo', client)
                  else message.info(label('importError'))
                  return Upload.LIST_IGNORE
                }}
              >
                <Button>{label('importTitle')}</Button>
              </Upload>
              <Dropdown menu={{ items: exportMenuItems }} disabled={!selected.length}>
                <Button disabled={!selected.length}>
                  <Space>
                    {label('exportSelected')} ({selected.length})
                    <DownOutlined />
                  </Space>
                </Button>
              </Dropdown>
              <Space size={6} style={{ marginLeft: 4 }}>
                {masked ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                <Typography.Text type="secondary">{label('maskToggle')}</Typography.Text>
                <Switch size="small" checked={masked} onChange={setMasked} />
              </Space>
            </Space>
          )}
          beforeSearchSubmit={() => setSelected([])}
          search={{ span: 4 }}
          scroll={{ x: 'max-content' }}
          showOptionColumn
          hiddenDeleteBtn
          opColumnWidth={390}
          renderOptionColumn={(record: Customer.ListItem) => {
            const enabled = record.userInfo?.status === 1
            const action = intl.formatMessage({ id: enabled ? 'mt.jinyong' : 'mt.qiyong' })
            return (
              <Space>
                <a onClick={() => open(record, 'Overview')}>
                  <FormattedMessage id="common.bianji" />
                </a>
                <a onClick={() => openTagEditor(record)}>{label('manageTags')}</a>
                {capabilities?.openAccounts && <AddOrEditModalForm client={record} reload={reload} />}
                {capabilities?.closeClients && <ClosureButton client={record} reload={reload} />}
                {capabilities?.manageClients && !record.closureId && (enabled || record.userInfo?.status === 0) && (
                  <Popconfirm
                    title={action + ' #' + record.id + '?'}
                    description={enabled ? label('disable') : undefined}
                    onConfirm={() => handleToggleClientStatus(record)}
                  >
                    <a>{action}</a>
                  </Popconfirm>
                )}
              </Space>
            )
          }}
          getRequestResult={(result) => setTotal(result?.total || 0)}
          action={{ query: getClientList }}
          getInstance={(instance) => (instanceRef.current = instance)}
        />
      </div>

      {contextMenu && (
        <Dropdown
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) setContextMenu(null)
          }}
          menu={{
            items: buildContextMenuItems(contextMenu.record),
            onClick: () => setContextMenu(null)
          }}
        >
          <div style={{ position: 'fixed', left: contextMenu.x, top: contextMenu.y, width: 1, height: 1, zIndex: 1050 }} />
        </Dropdown>
      )}

      <Modal
        open={Boolean(tagModalClient)}
        title={`${label('manageTags')} ${tagModalClient?.id ? `#${tagModalClient.id}` : ''}`}
        onCancel={() => setTagModalClient(null)}
        onOk={saveClientTags}
        confirmLoading={savingTags}
        destroyOnClose
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
          {label('manualTagsHint')}
        </Typography.Paragraph>
        <Select
          mode="tags"
          style={{ width: '100%' }}
          value={editingTags}
          onChange={setEditingTags}
          options={tagOptions}
          tokenSeparators={[',', '，']}
          maxCount={32}
          allowClear
        />
      </Modal>

      <ModalForm
        draft={draft}
        info={modalInfo}
        tabActiveKey={tabActiveKey}
        ref={modalRef}
        close={() => {
          setModalInfo({})
          setDraft(undefined)
        }}
        reload={reload}
      />
    </PageContainer>
  )
}
