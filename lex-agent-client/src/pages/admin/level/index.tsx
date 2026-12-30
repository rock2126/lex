import Tabs from '@/components/Admin/Tabs'
import Iconfont from '@/components/Base/Iconfont'
import { SOURCE_CURRENCY } from '@/constants'
import { getEnum } from '@/constants/enum'
import { getRebateStandardsQuery } from '@/services/api/agent'
import { formatNum } from '@/utils'
import { push } from '@/utils/navigator'
import { FormattedMessage, useIntl, useParams } from '@umijs/max'
import { Empty } from 'antd'
import { observer } from 'mobx-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

type ModeKey = 'rebateConfigVOList' | 'multiLevelConfigVOList'

function Level() {
  const intl = useIntl()
  const { uid } = useParams()
  const [data, setData] = useState<Agent.LevelConfig | null>(null)
  const [modeKey, setModeKey] = useState<ModeKey>('multiLevelConfigVOList')
  const latestRequestId = useRef(0)

  const onQuery = useCallback(async () => {
    const requestId = ++latestRequestId.current
    if (typeof uid !== 'string' || !/^\d+$/.test(uid)) {
      setData(null)
      return
    }

    setData(null)
    try {
      const response = await getRebateStandardsQuery({ userId: uid })
      if (latestRequestId.current === requestId) {
        setData(response.success && response.data ? response.data : null)
      }
    } catch {
      if (latestRequestId.current === requestId) setData(null)
    }
  }, [uid])

  useEffect(() => {
    onQuery()
  }, [onQuery])

  const modes = useMemo(
    () => [
      { key: 'multiLevelConfigVOList', label: intl.formatMessage({ id: 'a.duocengjimoshifanyong' }) },
      { key: 'rebateConfigVOList', label: intl.formatMessage({ id: 'a.dengjimoshifanyong' }) }
    ],
    [intl]
  )

  const conditions = [
    {
      key: 'tradeVolume',
      label: intl.formatMessage({ id: 'a.jiaoyiliang' }),
      achieved: data?.achievedTradeVolume,
      target: data?.tradeVolume,
      unit: intl.formatMessage({ id: 'mt.shou2' })
    },
    {
      key: 'userCount',
      label: intl.formatMessage({ id: 'a.jiaoyirenshu' }),
      achieved: data?.achievedUserCount,
      target: data?.userCount,
      unit: intl.formatMessage({ id: 'a.ge' })
    },
    {
      key: 'netDeposit',
      label: intl.formatMessage({ id: 'a.jinrujin' }),
      achieved: data?.achievedNetDeposit,
      target: data?.netDeposit,
      unit: SOURCE_CURRENCY
    },
    {
      key: 'netValue',
      label: intl.formatMessage({ id: 'a.jingzhi' }),
      achieved: data?.achievedNetValue,
      target: data?.netValue,
      unit: SOURCE_CURRENCY
    }
  ]

  const config: (Agent.MultiLevelConfigInfo | Agent.RebateConfigInfo)[] = data?.[modeKey] || []

  return (
    <div className="min-h-full overflow-hidden rounded-2xl bg-[var(--agent-surface)] text-[var(--color-text-primary)] md:rounded-[28px]">
      <div className="bg-[var(--card-gradient-header-bg)] px-5 pt-5 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => push('/customer')}
              aria-label={intl.formatMessage({ id: 'common.back' })}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[var(--agent-surface-subtle)]"
            >
              <Iconfont name="a-bianzu11" color="var(--color-text-primary)" size={24} />
            </button>
            <span className="text-base font-medium">
              <FormattedMessage id="a.hezuohuobandengji" />
            </span>
          </div>
          <span className="rounded bg-[var(--agent-surface)] px-2.5 py-1 text-sm">
            {data?.userType ? getEnum().Enum.UserType[data.userType]?.text ?? '—' : '—'}
          </span>
        </div>
        <div className="mt-5 text-lg font-medium">{data?.levelName || '—'}</div>
      </div>

      <section className="px-4 py-5">
        <h2 className="mb-3 text-base font-medium">
          <FormattedMessage id="a.zigeyaoqiu" />
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {conditions.map((condition) => (
            <div
              key={condition.key}
              className="flex min-h-[72px] flex-col justify-center gap-1 rounded-2xl border border-[var(--agent-border)] bg-[var(--agent-surface-subtle)] px-3 py-2"
            >
              <div className="text-xs text-[var(--color-text-secondary)]">{condition.label}</div>
              <div className="text-sm font-medium">
                {condition.achieved === undefined || condition.achieved === null ? '—' : formatNum(condition.achieved)}
                <span className="text-[var(--color-text-secondary)]">&nbsp;/&nbsp;</span>
                {condition.target === undefined || condition.target === null ? '—' : formatNum(condition.target)}
                <span className="ml-1 text-[var(--color-text-secondary)]">{condition.unit}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-[var(--agent-border)] pb-8">
        <Tabs
          tabList={modes}
          activeKey={modeKey}
          tabBarStyle={{ paddingLeft: 8 }}
          onChangeTab={(activeKey) => setModeKey(activeKey as ModeKey)}
        />
        {config.length ? (
          <div className="space-y-3 px-3 pt-3">
            {config.map((item, index) => (
              <div
                key={item.id ?? item.sortIndex ?? index}
                className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--agent-border)] bg-[var(--agent-surface)] p-4"
              >
                <div>
                  <div className="text-xs text-[var(--color-text-secondary)]">{intl.formatMessage({ id: 'a.zhanghuzu' })}</div>
                  <div className="mt-1 break-words text-sm">{item.accountGroupName || '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--color-text-secondary)]">{intl.formatMessage({ id: 'a.jiaoyipinzhong' })}</div>
                  <div className="mt-1 break-words text-sm">{item.symbol || '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--color-text-secondary)]">{intl.formatMessage({ id: 'a.leixing' })}</div>
                  <div className="mt-1 text-sm">{getEnum().Enum.RebateType[item.rebateType ?? '']?.text ?? '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--color-text-secondary)]">{intl.formatMessage({ id: 'a.tongjizhouqi' })}</div>
                  <div className="mt-1 text-sm">{getEnum().Enum.StatisticPeriod[item.statisticPeriod ?? '']?.text ?? '—'}</div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-[var(--color-text-secondary)]">{intl.formatMessage({ id: 'a.zhi' })}</div>
                  <div className="mt-1 text-sm">
                    {item.rebateValue === undefined || item.rebateValue === null
                      ? '—'
                      : `${formatNum(item.rebateValue)} ${item.rebateType === 'FIXED_AMOUNT' ? SOURCE_CURRENCY : '%'}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-12">
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        )}
      </section>
    </div>
  )
}

export default observer(Level)
