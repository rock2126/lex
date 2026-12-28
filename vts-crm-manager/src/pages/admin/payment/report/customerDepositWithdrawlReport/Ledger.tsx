import { useAccess } from '@umijs/max'
import { useLocalStorageState, useRequest } from 'ahooks'
import { Alert, Button, Checkbox, Dropdown, message, Popover, Space, Table, Typography } from 'antd'
import { saveAs } from 'file-saver'
import { type HTMLAttributes, useState } from 'react'

import { fundingEntries, type FundingEntry, type FundingQuery } from '@/services/api/payment/report/funding'
import { push } from '@/utils/navigator'

import { useLabels } from './labels'

const fields = [
  'accountId',
  'accountName',
  'type',
  'amount',
  'balance',
  'currency',
  'clientId',
  'clientName',
  'groupName',
  'id',
  'orderNo',
  'created',
  'kycStatus',
  'actor',
  'remark'
] as const

const defaultHidden: string[] = ['kycStatus', 'actor', 'remark']

const balanceTypeFallbacks: Record<string, string> = {
  DEPOSIT: 'Deposit',
  WITHDRAW: 'Withdraw',
  WITHDRAWAL: 'Withdraw',
  CREDIT_IN: 'Credit In',
  CREDIT_OUT: 'Credit Out',
  COMMISSION: 'Commission',
  INTEREST: 'Interest',
  TAX: 'Tax',
  DIVIDEND: 'Dividend',
  BONUS: 'Bonus',
  CHARGE: 'Charge',
  CORRECTION: 'Correction'
}

export default function Ledger({ query, types }: { query: FundingQuery; types: Record<string, string> }) {
  const access = useAccess()
  const t = useLabels()
  const [hidden, setHidden] = useLocalStorageState<string[]>('payment.funding.hidden', { defaultValue: defaultHidden })
  const [page, setPage] = useState({ current: 1, size: 20 })
  const { data, loading, refresh } = useRequest(() => fundingEntries(query, page.current, page.size), { refreshDeps: [query, page] })
  const visible = fields.filter((key) => key === 'accountId' || !hidden?.includes(key))
  const title = (field: (typeof fields)[number]) => t(field === 'groupName' ? 'groups' : field)
  const text = (row: FundingEntry, field: (typeof fields)[number]) => {
    if (field === 'type') {
      const code = String(row.type || '').trim()
      return types[code] || balanceTypeFallbacks[code.toUpperCase()] || code
    }
    if (field === 'actor') {
      const rawActor = (row.actor || '').trim()
      const lower = rawActor.toLowerCase()
      if (row.actorType === 'crm' || lower === 'crm') return 'CRM'
      if (row.actorType === 'system' || lower === 'system') return t('system')
      if (row.actorType === 'client' || lower === 'customer' || lower === 'client') {
        return (row.clientName || row.actorName || '').trim() || t('customer')
      }
      if (row.actorType === 'manager' || rawActor) return (row.actorName || rawActor).trim()
      return t('system')
    }
    return row[field] ?? ''
  }
  const line = (row: FundingEntry) => visible.map((key) => text(row, key))
  const rows = loading ? [] : data?.data?.records ?? []
  const exportPage = () => {
    const csv = [visible.map(title), ...rows.map(line)]
      .map((row) =>
        row
          .map(
            (value) =>
              '"' +
              value.replace(/^[\s=+@-]/, (prefix) => (/^-?\d+(\.\d+)?$/.test(value) ? prefix : "'" + prefix)).replace(/"/g, '""') +
              '"'
          )
          .join(',')
      )
      .join('\r\n')
    saveAs(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'funding.csv')
  }
  const account = (row: FundingEntry, tab = 'Overview') =>
    push('/customer/account/edit/' + encodeURIComponent(row.accountId) + '?key=' + tab)
  const client = (row: FundingEntry) => push('/operations/customer/view/' + encodeURIComponent(row.clientId))
  const canAccount = access.canAction('customer:account:edit')
  const canClient = access.canAdmin({ code: 'operations:customer:view' })
  const menu = (row: FundingEntry) => ({
    items: [
      ...(canAccount
        ? [
            { key: 'account', label: t('details'), onClick: () => account(row) },
            { key: 'trade', label: t('trade'), onClick: () => account(row, 'Trade') },
            { key: 'history', label: t('history'), onClick: () => account(row, 'HistoryClose') },
            { key: 'logs', label: t('logs'), onClick: () => account(row, 'Log') }
          ]
        : []),
      ...(canClient
        ? [
            {
              key: 'client',
              label: t('client'),
              disabled: !row.clientId,
              onClick: () => {
                if (row.clientId) client(row)
              }
            }
          ]
        : []),
      {
        key: 'copy',
        label: t('copy'),
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(line(row).join('\t'))
            message.success(t('copied'))
          } catch {
            message.error(t('copyFailed'))
          }
        }
      },
      {
        key: 'export',
        label: t('export'),
        disabled: !rows.length,
        onClick: exportPage
      }
    ]
  })
  if (!loading && (!data?.success || !data.data))
    return <Alert type="error" message={t('failed')} action={<Button onClick={refresh}>{t('retry')}</Button>} />
  return (
    <>
      <Space className="mb-3">
        <Popover
          trigger="click"
          content={
            <Checkbox.Group
              className="flex flex-col"
              value={visible}
              options={fields.map((value) => ({ label: title(value), value, disabled: value === 'accountId' }))}
              onChange={(values) => setHidden(fields.filter((key) => !values.includes(key)))}
            />
          }
        >
          <Button>{t('columns')}</Button>
        </Popover>
        <Button disabled={!rows.length} onClick={exportPage}>
          {t('export')}
        </Button>
      </Space>
      <Table<FundingEntry>
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={rows}
        scroll={{ x: 'max-content' }}
        components={{
          body: {
            row: (props: HTMLAttributes<HTMLTableRowElement> & { 'data-row-key'?: string }) => {
              const row = rows.find((item) => item.id === props['data-row-key'])
              const content = <tr {...props} />
              return row ? (
                <Dropdown trigger={['contextMenu']} menu={menu(row)}>
                  {content}
                </Dropdown>
              ) : (
                content
              )
            }
          }
        }}
        columns={[
          ...visible.map((field) => ({
            title: title(field),
            dataIndex: field,
            fixed: field === 'accountId' ? ('left' as const) : undefined,
            render: (_: unknown, row: FundingEntry) => {
              if (field === 'accountId' && canAccount)
                return <Typography.Link onClick={() => account(row)}>{row.accountId}</Typography.Link>
              if (field === 'clientId' && canClient && row.clientId)
                return <Typography.Link onClick={() => client(row)}>{row.clientId}</Typography.Link>
              return text(row, field) || '—'
            }
          })),
          {
            key: 'actions',
            fixed: 'right',
            render: (_, row) => (
              <Dropdown trigger={['click']} menu={menu(row)}>
                <Button size="small">•••</Button>
              </Dropdown>
            )
          }
        ]}
        pagination={{
          current: page.current,
          pageSize: page.size,
          total: Number(data?.data?.total || 0),
          showSizeChanger: true,
          onChange: (current, size) => setPage({ current: page.size === size ? current : 1, size })
        }}
      />
    </>
  )
}
