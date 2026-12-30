import Tabs from '@/components/Admin/Tabs'
import Iconfont from '@/components/Base/Iconfont'
import ListItem from '@/components/UI/ListItem'
import { SOURCE_CURRENCY } from '@/constants'
import { getEnum } from '@/constants/enum'
import { useLevel } from '@/hooks/app/useLevel'
import { View } from '@/pages/webapp/components/Base/View'
import { getRebateStandardsQuery } from '@/services/api/agent'
import { formatNum } from '@/utils'
import { cn } from '@/utils/cn'
import { FormattedMessage, useIntl, useParams } from '@umijs/max'
import { Divider, Empty } from 'antd'
import { PullToRefresh } from 'antd-mobile'
import { observer } from 'mobx-react'
import VirtualList from 'rc-virtual-list'
import { useCallback, useEffect, useRef, useState } from 'react'
import PopupRemark from './comp/PopupRemark'

function RebateDetail({ editable = false }: { editable?: boolean }) {
  const { mode } = useLevel()

  const intl = useIntl()

  const [modeKey, setModeKey] = useState<'rebateConfigVOList' | 'multiLevelConfigVOList'>('multiLevelConfigVOList')
  const [customerType, setCustomerType] = useState<Agent.UserType>()

  const [standards, setStandards] = useState<Agent.LevelConfig>({})
  const [value, setValue] = useState<Agent.RebateConfigInfo[]>([])
  const latestRequestId = useRef(0)

  const { uid } = useParams()

  const onQuery = useCallback(async () => {
    const requestId = ++latestRequestId.current
    if (typeof uid !== 'string' || !/^\d+$/.test(uid)) {
      setStandards({})
      setValue([])
      setCustomerType(undefined)
      return
    }

    setStandards({})
    setValue([])
    setCustomerType(undefined)
    try {
      const response = await getRebateStandardsQuery({ userId: uid })
      if (latestRequestId.current === requestId && response.success && response.data) {
        setStandards(response.data)
        setValue(response.data[modeKey] || [])
        setCustomerType(response.data.userType)
      }
    } catch {
      if (latestRequestId.current === requestId) {
        setStandards({})
        setValue([])
        setCustomerType(undefined)
      }
    }
  }, [uid, modeKey])

  useEffect(() => {
    onQuery()
  }, [onQuery])

  const onEdit = (item: any) => {
    console.log(item)
  }

  const renderListItem = (item: Agent.RebateConfigInfo) => {
    return (
      <div
        key={item.key}
        className="mx-3 rounded-2xl border border-[var(--agent-border)] bg-[var(--agent-surface)] p-4 mt-[14px]"
        onClick={() => {
          setItem(item)

          if (customerType === 'AGENT') {
            remarkRef.current?.show()
          }
        }}
      >
        <ListItem
          style={{
            gap: 12
          }}
          left={{
            renderItem: () => {
              return (
                <div className="flex flex-col items-start gap-1.5 justify-center">
                  <div className="text-sm text-[var(--color-text-primary)] font-medium">{intl.formatMessage({ id: 'a.zhanghuzu' })}</div>
                  <div className="text-sm text-[var(--color-text-secondary)]">{item.accountGroupName || '—'}</div>
                </div>
              )
            }
          }}
          center={{
            renderItem: () => {
              return (
                <div className="flex flex-col items-start gap-1.5 justify-center">
                  <div className="text-sm text-[var(--color-text-primary)] font-medium">
                    {intl.formatMessage({ id: 'a.jiaoyipinzhong' })}
                  </div>
                  <div className="text-sm text-[var(--color-text-secondary)]">{item.symbol || '—'}</div>
                </div>
              )
            }
          }}
          right={{
            renderItem: () => {
              return (
                <div className="flex flex-col items-end gap-1.5 justify-center">
                  <div className="text-sm text-[var(--color-text-primary)] font-medium">{intl.formatMessage({ id: 'a.leixing' })}</div>
                  <div className="text-sm text-[var(--color-text-secondary)]">
                    {getEnum().Enum.RebateType?.[item.rebateType ?? '']?.text ?? '—'}
                  </div>
                </div>
              )
            }
          }}
        />
        <ListItem
          style={{
            gap: 12,
            marginTop: 16
          }}
          left={{
            renderItem: () => {
              return (
                <div className="flex flex-col items-start gap-1.5 justify-center">
                  <div className="text-sm text-[var(--color-text-primary)] font-medium">{intl.formatMessage({ id: 'a.tongjizhouqi' })}</div>
                  <div className="text-sm text-[var(--color-text-secondary)]">
                    {getEnum().Enum.StatisticPeriod?.[item.statisticPeriod ?? '']?.text ?? '—'}
                  </div>
                </div>
              )
            }
          }}
          center={{
            renderItem: () => {
              return editable ? (
                <div className="flex flex-col items-start gap-1.5 justify-center">
                  <div className="text-sm text-[var(--color-text-primary)] font-medium">{intl.formatMessage({ id: 'a.zhi' })}</div>
                  <div className="text-sm text-[var(--color-text-secondary)]">
                    {item.rebateValue === null || item.rebateValue === undefined ? (
                      '—'
                    ) : (
                      <>
                        {formatNum(item.rebateValue)}&nbsp;{item.rebateType === 'FIXED_AMOUNT' ? SOURCE_CURRENCY : '%'}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <></>
              )
            }
          }}
          right={{
            renderItem: () => {
              return editable ? (
                <div className="flex flex-col items-end gap-1.5 justify-center">
                  <div className="text-sm text-[var(--color-text-primary)] font-medium">{intl.formatMessage({ id: 'a.beizhu' })}</div>
                  <div className="text-sm text-[var(--color-text-secondary)]">
                    <>
                      {item?.remark ? (
                        item?.remark
                      ) : (
                        <div
                          className="flex flex-row items-center justify-center text-green "
                          onClick={() => {
                            onEdit(item)
                            // action?.startEditable?.(record?.key)
                          }}
                        >
                          {item?.remark ?? <FormattedMessage id="common.add" />}
                        </div>
                      )}
                    </>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-end gap-1.5 justify-center">
                  <div className="text-sm text-[var(--color-text-primary)] font-medium">{intl.formatMessage({ id: 'a.zhi' })}</div>
                  <div className="text-sm text-[var(--color-text-secondary)]">
                    {item.rebateValue === null || item.rebateValue === undefined ? (
                      '—'
                    ) : (
                      <>
                        {formatNum(item.rebateValue)}&nbsp;{item.rebateType === 'FIXED_AMOUNT' ? SOURCE_CURRENCY : '%'}
                      </>
                    )}
                  </div>
                </div>
              )
            }
          }}
        />
      </div>
    )
  }

  const remarkRef = useRef<any>(null)
  const [item, setItem] = useState<Agent.RebateConfigInfo | null>(null)

  const handleOnSuccess = () => {
    remarkRef.current?.close()
    onQuery()
  }

  return (
    <div className="min-h-full overflow-hidden rounded-2xl bg-[var(--agent-surface)] text-[var(--color-text-primary)] md:rounded-[28px]">
      <div className="bg-[var(--card-gradient-header-bg)] px-5 pt-5 pb-4">
        <div className="flex justify-between items-center">
          <div className="flex gap-2 items-center">
            <div
              onClick={() => {
                history.back()
              }}
              className="bg-[var(--agent-surface-subtle)] cursor-pointer w-[38px] h-[38px] rounded-full flex items-center justify-center"
            >
              <Iconfont name="a-bianzu11" color="var(--color-text-primary)" size={26} />
            </div>
            <span className="text-base font-medium text-[var(--color-text-primary)]">
              <FormattedMessage id="a.duocengjimoshifanyong" />
            </span>
          </div>

          <div className="bg-[var(--agent-surface)] rounded text-sm leading-5 text-[var(--color-text-primary)] px-2.5 py-0.5 min-h-6 align-middle">
            {customerType ? getEnum().Enum.UserType[customerType]?.text ?? '—' : '—'}
          </div>
        </div>
      </div>
      <div className="w-full bg-[var(--agent-surface)] pb-[14px] overflow-y-auto min-h-[calc(100vh-5rem)]">
        <Tabs
          tabList={mode}
          activeKey={modeKey}
          tabBarGutter={28}
          tabBarStyle={{ paddingLeft: 8 }}
          onChangeTab={(activeKey, activeLabel) => {
            setModeKey(activeKey as 'rebateConfigVOList' | 'multiLevelConfigVOList')
          }}
        />

        <Divider style={{ marginTop: 0, marginBottom: 0 }} />

        <PullToRefresh onRefresh={onQuery}>
          {value.length > 0 ? (
            <View
              className={cn('pt-2 pb-[160px]')}
              style={{
                backgroundColor: 'var(--agent-surface)',
                borderRadius: 8,
                paddingTop: 10
              }}
            >
              <VirtualList
                itemKey="id"
                data={value}
                // extraRender={() => <View>{data.length < total ? <GetMore onClick={onEndReached} /> : <End />}</View>}
              >
                {(item: Agent.RebateConfigInfo) => {
                  return renderListItem(item)
                }}
              </VirtualList>
            </View>
          ) : (
            <View className={cn('flex flex-col items-center justify-center h-80')}>
              <Empty />
            </View>
          )}
        </PullToRefresh>
      </div>

      {/* 移动端： 备注 */}
      <PopupRemark ref={remarkRef} item={item} onSuccess={handleOnSuccess} standards={standards} />
    </div>
  )
}

export default observer(RebateDetail)
