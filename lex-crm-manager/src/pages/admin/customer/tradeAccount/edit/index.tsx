import { FormattedMessage, useIntl, useParams, useRequest, useSearchParams } from '@umijs/max'
import { Button, Space, Spin } from 'antd'
import { observer } from 'mobx-react'
import qs from 'qs'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import Hidden from '@/components/Base/Hidden'
import Iconfont from '@/components/Base/Iconfont'
import { useStores } from '@/context/mobxProvider'
import usePageVisibility from '@/hooks/usePageVisibility'
import { getClientDetail } from '@/services/api/crm/customer'
import { getAccountDetail } from '@/services/api/tradeCore/account'
import { push } from '@/utils/navigator'

import { SYSTEM_USER_ID } from '../../parityUtils'
import { useAccountLabels } from '../labels'
import Balance from './form/Balance'
import Exposure from './form/Exposure'
import HistoryClose from './form/HistoryClose'
import HistoryPending from './form/HistoryPending'
import HistoryPosition from './form/HistoryPosition'
import Overview from './form/Overview'
import Permission from './form/Permission'
import Security from './form/Security'
import Trade from './form/Trade'

function Add() {
  const [, startTransition] = useTransition() // 切换内容，不阻塞渲染，提高整体响应性
  const { trade, ws } = useStores()
  const intl = useIntl()
  const text = useAccountLabels()

  const [activeKey, setActiveKey] = useState('Overview')
  const tabList = [
    {
      label: intl.formatMessage({ id: 'mt.gailan' }),
      key: 'Overview',
      icon: 'qiehuan-gailan',
      component: Overview
    },
    {
      label: intl.formatMessage({ id: 'mt.quanxian' }),
      key: 'Permission',
      icon: 'qiehuan-quanxian',
      component: Permission
    },
    {
      label: text('security'),
      key: 'Security',
      icon: 'qiehuan-quanxian',
      component: Security
    },
    {
      label: text('exposure'),
      key: 'Exposure',
      icon: 'qiehuan-gailan',
      component: Exposure
    },
    {
      label: intl.formatMessage({ id: 'mt.jiaoyi' }),
      key: 'Trade',
      icon: 'qiehuan-jiaoyi',
      component: Trade
    },
    {
      label: intl.formatMessage({ id: 'mt.jieyu' }),
      key: 'Balance',
      icon: 'qiehuan-yufukuan',
      component: Balance
    },
    {
      label: intl.formatMessage({ id: 'mt.lishiweituo' }),
      key: 'HistoryPending',
      icon: 'baojia',
      component: HistoryPending
    },
    {
      label: intl.formatMessage({ id: 'mt.shilichengjiao' }),
      key: 'HistoryClose',
      icon: 'chengjiaolishi',
      component: HistoryClose
    },
    {
      label: intl.formatMessage({ id: 'mt.lishichicang' }),
      key: 'HistoryPosition',
      icon: 'qiehuan-huobi',
      component: HistoryPosition
    }
  ]

  const activeIcon = tabList.find((item) => item.key === activeKey)?.icon as string

  const params = useParams()
  const id = params.id

  const isFullScreen = [
    'Overview',
    'Balance',
    'Trade',
    'HistoryClose',
    'Security',
    'Exposure',
    'Safety',
    'HistoryPending',
    'HistoryPosition'
  ].includes(activeKey)

  const [searchParams] = useSearchParams()
  const currentTabKey = searchParams.get('key')

  const { loading, data, run } = useRequest(getAccountDetail, { manual: true })
  const initial = data?.data

  const [clientInfo, setClientInfo] = useState<Customer.ListItem>()
  const requestVersion = useRef(0)

  const updateAccount = async (info?: Account.AccountPageListItem) => {
    if (!info?.clientId || info.clientId === SYSTEM_USER_ID || info.id !== id) return
    const version = ++requestVersion.current
    const res = await getClientDetail({ id: info.clientId })
    if (requestVersion.current !== version) return
    const account = res.data?.accountList?.find((item) => String(item.id) === id)
    if (!res.success || !account) {
      trade.clearAccountDetail()
      setClientInfo(undefined)
      return
    }
    trade.setCurrentAccountInfo(account, info)
    setClientInfo(res.data)
  }

  useEffect(() => {
    if (id) run({ id })
    return () => {
      ++requestVersion.current
      trade.clearAccountDetail()
      ws.close()
    }
  }, [id])

  useEffect(() => {
    updateAccount(initial)
  }, [initial, id])

  const boundId = trade.accountDetail?.id
  const info = boundId === id && trade.accountDetail ? trade.accountDetail : initial

  useEffect(() => {
    if (id && id === boundId && (activeKey === 'Trade' || activeKey === 'Balance')) {
      trade.fetchAccountInfo(id)
      if (activeKey === 'Balance') trade.getPositionList(true)
    }
  }, [activeKey, boundId, id])

  usePageVisibility(
    () => {
      if (!id) return
      if (id !== boundId) return run({ id })
      trade.fetchAccountInfo(id)
      if (activeKey === 'Balance' || activeKey === 'Trade') trade.getPositionList(activeKey === 'Balance')
    },
    () => {}
  )

  useEffect(() => {
    if (currentTabKey && tabList.some((tab) => tab.key === currentTabKey)) {
      setActiveKey(currentTabKey)
    }
  }, [currentTabKey])

  const locationParams = useMemo(() => {
    return Object.fromEntries(searchParams.entries())
  }, [searchParams])

  const hasBoundClient = Boolean(info?.clientId && info.clientId !== SYSTEM_USER_ID)

  const IconDom = (
    <div className="border-gray-150 border-[2px] rounded-full w-[125px] h-[125px] flex items-center justify-center">
      <Iconfont name={activeIcon} width={40} height={40} />
    </div>
  )

  return (
    <PageContainer
      tabList={tabList}
      pageTitle={
        <Space>
          <div>
            <span className="text-primary text-sm">
              <FormattedMessage id="mt.yonghuuid" />：
            </span>
            <span className="text-primary text-base font-semibold">{info?.userAccount || SYSTEM_USER_ID}</span>
          </div>
          {info && (
            <Button
              size="small"
              onClick={() => push(hasBoundClient ? `/customer/list?keyword=${encodeURIComponent(info.clientId)}` : '/customer/list')}
            >
              {hasBoundClient ? '客户详情' : '新增客户'}
            </Button>
          )}
        </Space>
      }
      tabPersistence
      onBack={() => {
        push(`/customer/account?${qs.stringify(locationParams)}`)
      }}
      showBack
      pageBgColorMode="white"
      contentStyle={{ paddingTop: isFullScreen ? 20 : 57, paddingInline: activeKey === 'Trade' ? 15 : isFullScreen ? 40 : 83 }}
      onChangeTab={(activeKey) => {
        startTransition(() => {
          setActiveKey(activeKey)
        })
      }}
      tabActiveKey={activeKey}
    >
      <Spin spinning={loading}>
        {info && id === info.id && (
          <div className="flex items-start">
            {!isFullScreen && <div className="mr-[60px]">{IconDom}</div>}
            <div style={{ width: isFullScreen ? '100%' : '75%' }}>
              {tabList.map((item) => {
                if (item.key === 'Trade' && (id !== boundId || !clientInfo?.accountList?.some((row) => String(row.id) === id))) return null
                const Component = item.component
                return (
                  <Hidden show={activeKey === item.key} key={item.key + id}>
                    <Component
                      iconDom={IconDom}
                      initialValues={{
                        ...info,
                        clientInfo
                      }}
                      active={activeKey === item.key}
                      reload={run}
                    />
                  </Hidden>
                )
              })}
            </div>
          </div>
        )}
      </Spin>
    </PageContainer>
  )
}

export default observer(Add)
