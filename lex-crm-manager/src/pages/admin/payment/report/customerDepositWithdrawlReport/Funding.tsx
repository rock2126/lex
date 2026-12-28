import { Alert, Button, Card, DatePicker, Input, Select, Space, Typography } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'

import { getEnum } from '@/constants/enum'
import type { FundingOptions, FundingQuery, Period } from '@/services/api/payment/report/funding'

import { recent } from './analysis'
import { useLabels } from './labels'
import Ledger from './Ledger'
import Summary from './Summary'

export default function Funding({ ledger, groups }: { ledger: boolean; groups: FundingOptions['groups'] }) {
  const t = useLabels()
  const records = getEnum().Enum.CustomerBalanceRecordType
  const types: Record<string, string> = {
    10: records.DEPOSIT.text,
    11: records.DEPOSIT_SIMULATE.text,
    20: records.WITHDRAWAL.text,
    51: t('creditIn'),
    52: t('creditOut'),
    30: records.MARGIN.text,
    40: records.PROFIT.text,
    41: records.HANDLING_FEES.text,
    42: records.INTEREST_FEES.text,
    50: records.GIFT.text,
    60: records.TRANSFER.text,
    70: records.FOLLOW_PROFIT.text,
    80: records.BACK.text,
    90: t('activity'),
    110: records.DIVIDEND.text,
    120: t('commission'),
    130: t('tax'),
    999: records.ZERO.text,
    1000: records.BALANCE.text,
    DEPOSIT: records.DEPOSIT.text,
    WITHDRAW: records.WITHDRAWAL.text,
    CREDIT_IN: t('creditIn'),
    CREDIT_OUT: t('creditOut'),
    COMMISSION: t('commission'),
    INTEREST: records.INTEREST_FEES.text,
    TAX: t('tax'),
    DIVIDEND: records.DIVIDEND.text,
    BONUS: t('bonus'),
    CHARGE: t('charge'),
    CORRECTION: t('correction')
  }
  const [draft, setDraft] = useState(() => recent('DAY'))
  const [query, setQuery] = useState(draft)
  const edit = (patch: Partial<FundingQuery>) => setDraft({ ...draft, ...patch })
  const maxDays = draft.period === 'DAY' ? 366 : draft.period === 'WEEK' ? 366 * 7 : 366 * 30
  const invalid = dayjs(draft.end).diff(draft.start, 'day') >= maxDays
  const search = () => {
    if (!invalid)
      setQuery({ ...draft, keyword: draft.keyword?.trim() || undefined, currency: draft.currency?.trim().toUpperCase() || undefined })
  }
  return (
    <Space direction="vertical" size="middle" className="w-full">
      <Card size="small">
        <Space wrap className="mb-2">
          {!ledger && (
            <Select<Period>
              value={draft.period}
              style={{ width: 115 }}
              options={(['DAY', 'WEEK', 'MONTH', 'QUARTER', 'YEAR'] as const).map((value) => ({ label: t(value), value }))}
              onChange={(period) => edit(recent(period))}
            />
          )}
          <DatePicker.RangePicker
            allowClear={false}
            value={[dayjs(draft.start), dayjs(draft.end)]}
            onChange={(_, [start, end]) => edit({ start, end })}
          />
          <Select
            mode="multiple"
            maxTagCount={1}
            maxCount={100}
            optionFilterProp="label"
            allowClear
            placeholder={t('groups')}
            value={draft.groups}
            onChange={(groups) => edit({ groups })}
            style={{ minWidth: 170 }}
            options={groups.map(({ id, name }) => ({ value: id, label: name }))}
          />
          <Input
            placeholder={t('currency')}
            style={{ width: 105 }}
            maxLength={16}
            allowClear
            value={draft.currency}
            onChange={(event) => edit({ currency: event.target.value })}
            onPressEnter={search}
          />
          {ledger && (
            <Select
              allowClear
              placeholder={t('type')}
              style={{ width: 165 }}
              value={draft.type}
              options={Object.entries(types).map(([value, label]) => ({ value, label }))}
              onChange={(type) => edit({ type })}
            />
          )}
          <Input
            allowClear
            maxLength={64}
            placeholder={t('keyword') + (ledger ? ' / ' + t('id') : '')}
            style={{ width: 310 }}
            value={draft.keyword}
            onChange={(event) => edit({ keyword: event.target.value })}
            onPressEnter={search}
          />
          <Button type="primary" disabled={invalid} onClick={search}>
            {t('search')}
          </Button>
          <Button
            onClick={() => {
              const reset = recent('DAY')
              setDraft(reset)
              setQuery(reset)
            }}
          >
            {t('reset')}
          </Button>
        </Space>
        {invalid ? (
          <Alert type="warning" message={t('range')} />
        ) : (
          <Typography.Text type="secondary">
            {t(ledger ? 'ledgerRule' : 'rule')} · {query.start} ~ {query.end}
          </Typography.Text>
        )}
      </Card>
      {ledger ? <Ledger key={JSON.stringify(query)} query={query} types={types} /> : <Summary query={query} />}
    </Space>
  )
}
