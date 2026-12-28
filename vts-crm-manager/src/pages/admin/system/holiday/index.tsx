import { InfoCircleOutlined } from '@ant-design/icons'
import { FormattedMessage, getLocale } from '@umijs/max'
import { Alert, Collapse, Input, Space, Tag, Typography } from 'antd'
import { useCallback, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import { getHolidayPageList, removeHoliday, reorderHolidays, toggleHolidayStatus } from '@/services/api/tradeCore/holiday'
import { message } from '@/utils/message'

import ModalForm from './comp/ModalForm'
import { detectShadowedDenyRules, evaluateHolidayRules, reorderHolidayList } from './model'
import { getColumns } from './tableConfig'

const COPY = {
  'zh-CN': {
    guideTitle: '假期规则优先级说明与生效验证（自上而下匹配：先允许覆盖后禁止）',
    guideRule1: '1. 00:00 - 00:00 表示全天禁止交易（DENY）；正时段（如 10:00 - 12:00）表示允许交易（ALLOW）。',
    guideRule2: '2. 系统按列表从上到下依次匹配：后续的【允许规则】可覆盖先前的【禁止规则】；后续的【禁止规则】不可覆盖先前的【允许规则】。',
    guideRule3: '3. 若需为同一品种设置多个可交易时段，请先放置全天禁止规则，再在其下方添加多个允许时段规则。',
    simSymbol: '模拟品种路径（如 Forex/GBPUSD）',
    simDate: '模拟日期（YYYY-MM-DD）',
    simUnaffected: '不受假期影响（按常规交易时间）',
    simBlocked: '全天禁止交易',
    simAllowed: '允许交易时段：',
    shadowedAlertTitle: '检测到被屏蔽的禁止规则',
    reorderSuccess: '规则优先级已更新',
    statusUpdated: '状态已更新'
  },
  'zh-TW': {
    guideTitle: '假期規則優先級說明與生效驗證（自上而下匹配：先允許覆蓋後禁止）',
    guideRule1: '1. 00:00 - 00:00 表示全天禁止交易（DENY）；正時段（如 10:00 - 12:00）表示允許交易（ALLOW）。',
    guideRule2: '2. 系統按列表從上到下依序匹配：後續的【允許規則】可覆蓋先前的【禁止規則】；後續的【禁止規則】不可覆蓋先前的【允許規則】。',
    guideRule3: '3. 若需為同一品種設定多個可交易時段，請先放置全天禁止規則，再於下方新增多個允許時段規則。',
    simSymbol: '模擬品種路徑（如 Forex/GBPUSD）',
    simDate: '模擬日期（YYYY-MM-DD）',
    simUnaffected: '不受假期影響（按常規交易時間）',
    simBlocked: '全天禁止交易',
    simAllowed: '允許交易時段：',
    shadowedAlertTitle: '偵測到被屏蔽的禁止規則',
    reorderSuccess: '規則優先級已更新',
    statusUpdated: '狀態已更新'
  },
  'en-US': {
    guideTitle: 'Holiday Rule Precedence & Simulator (Top-Down: Earlier Allow Overrides Later Deny)',
    guideRule1: '1. 00:00 - 00:00 blocks trading all day (DENY); a positive window (e.g. 10:00 - 12:00) allows trading (ALLOW).',
    guideRule2:
      '2. Rules evaluate top-to-bottom: later ALLOW rules override earlier DENY rules, but later DENY rules never override earlier ALLOW rules.',
    guideRule3: '3. To define multiple tradable windows on a holiday, place the DENY rule first, then add ALLOW rules beneath it.',
    simSymbol: 'Test symbol path (e.g. Forex/GBPUSD)',
    simDate: 'Test date (YYYY-MM-DD)',
    simUnaffected: 'Not affected by holidays (normal schedule)',
    simBlocked: 'Full-day trading blocked',
    simAllowed: 'Allowed windows:',
    shadowedAlertTitle: 'Shadowed DENY rule(s) detected',
    reorderSuccess: 'Rule priority updated',
    statusUpdated: 'Status updated'
  }
} as const

export default function List() {
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const instanceRef = useRef<Instance>()
  const [records, setRecords] = useState<Holiday.HolidayPageListItem[]>([])
  const [togglingId, setTogglingId] = useState<string | undefined>(undefined)
  const [simSymbol, setSimSymbol] = useState<string>('Forex/GBPUSD')
  const [simDate, setSimDate] = useState<string>(() => new Date().toISOString().slice(0, 10))

  const shadowedWarnings = useMemo(() => detectShadowedDenyRules(records), [records])
  const shadowedIds = useMemo(() => new Set(shadowedWarnings.map((w) => w.shadowedRuleId)), [shadowedWarnings])
  const simResult = useMemo(() => evaluateHolidayRules(records, simSymbol, simDate), [records, simSymbol, simDate])

  const handleMove = useCallback(
    async (index: number, direction: 'up' | 'down') => {
      const next = reorderHolidayList(records, index, direction)
      setRecords(next)
      await reorderHolidays(next)
      message.info(t.reorderSuccess)
      instanceRef.current?.action?.reload()
    },
    [records, t.reorderSuccess]
  )

  const handleToggleStatus = useCallback(
    async (record: Holiday.HolidayPageListItem, enabled: boolean) => {
      const recordId = String(record.id ?? '')
      setTogglingId(recordId)
      try {
        const res = await toggleHolidayStatus(record, enabled ? 'ENABLE' : 'DISABLED')
        if (res?.success) {
          message.info(t.statusUpdated)
          instanceRef.current?.action?.reload()
        }
      } finally {
        setTogglingId(undefined)
      }
    },
    [t.statusUpdated]
  )

  const columns = useMemo(
    () =>
      getColumns({
        totalCount: records.length,
        togglingId,
        shadowedIds,
        onMove: handleMove,
        onToggleStatus: handleToggleStatus
      }),
    [records.length, togglingId, shadowedIds, handleMove, handleToggleStatus]
  )

  return (
    <PageContainer pageBgColorMode="gray">
      <Space direction="vertical" size={12} className="w-full mb-3">
        {shadowedWarnings.length > 0 && (
          <Alert
            type="warning"
            showIcon
            message={t.shadowedAlertTitle}
            description={
              <ul className="list-disc pl-4 m-0">
                {shadowedWarnings.map((w) => (
                  <li key={`${w.shadowedRuleId}-${w.shadowedByRuleId}`}>{w.reason}</li>
                ))}
              </ul>
            }
          />
        )}

        <Collapse
          size="small"
          items={[
            {
              key: 'precedence-guide',
              label: (
                <Space>
                  <InfoCircleOutlined className="text-blue-500" />
                  <span>{t.guideTitle}</span>
                </Space>
              ),
              children: (
                <Space direction="vertical" size={8} className="w-full">
                  <Typography.Text className="text-xs">{t.guideRule1}</Typography.Text>
                  <Typography.Text className="text-xs">{t.guideRule2}</Typography.Text>
                  <Typography.Text className="text-xs">{t.guideRule3}</Typography.Text>
                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
                    <Input
                      size="small"
                      style={{ width: 220 }}
                      value={simSymbol}
                      placeholder={t.simSymbol}
                      onChange={(e) => setSimSymbol(e.target.value)}
                    />
                    <Input
                      size="small"
                      style={{ width: 150 }}
                      value={simDate}
                      placeholder={t.simDate}
                      onChange={(e) => setSimDate(e.target.value)}
                    />
                    {!simResult.isAffected ? (
                      <Tag color="default">{t.simUnaffected}</Tag>
                    ) : simResult.isFullDayBlocked ? (
                      <Tag color="error">{t.simBlocked}</Tag>
                    ) : (
                      <Space size={4}>
                        <Typography.Text className="text-xs">{t.simAllowed}</Typography.Text>
                        {simResult.allowedIntervals.map((iv) => (
                          <Tag color="success" key={`${iv.start}-${iv.end}`}>
                            {iv.start} - {iv.end}
                          </Tag>
                        ))}
                      </Space>
                    )}
                  </div>
                </Space>
              )
            }
          ]}
        />
      </Space>

      <StandardTable
        columns={columns}
        tableExtraRender={() => (
          <ModalForm
            trigger={
              <AddButton>
                <FormattedMessage id="mt.xinzengjiaqi" />
              </AddButton>
            }
            existingRules={records}
            reload={() => instanceRef.current?.action?.reload()}
          />
        )}
        renderEditBtn={(record, _index, action) => (
          <ModalForm
            trigger={
              <a className="!text-primary text-sm font-medium">
                <FormattedMessage id="common.bianji" />
              </a>
            }
            info={record}
            existingRules={records}
            reload={() => action?.reload()}
          />
        )}
        search={{ span: 4 }}
        showOptionColumn
        action={{
          query: async (params) => {
            const res = await getHolidayPageList(params)
            if (res?.success && Array.isArray(res.data?.records)) {
              setRecords(res.data.records)
            }
            return res
          },
          del: (params) => removeHoliday({ ids: String(params.id) })
        }}
        getInstance={(instance) => (instanceRef.current = instance)}
      />
    </PageContainer>
  )
}
