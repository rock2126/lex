import { FormattedMessage, useIntl } from '@umijs/max'
import { Alert, FormInstance, Spin, Tooltip } from 'antd'
import { md5 } from 'js-md5'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

import Modal from '@/components/Admin/Modal'
import Hidden from '@/components/Base/Hidden'
import AddOrEditModalForm from '@/pages/admin/customer/tradeAccount/list/AddOrEditModalForm'
import { addClient, getClientDetail, updateClient } from '@/services/api/crm/customer'
import { message } from '@/utils/message'

import { canOpenTradeAccountForClient } from '../../parityUtils'
import { useClientLabel } from '../labels'
import AccountInfo from './form/AccountInfo'
import BankCard from './form/BankCard'
import Overview from './form/Overview'
import TradeAccount from './form/TradeAccount'

type IProps = {
  trigger?: JSX.Element
  info?: Customer.ListItem
  draft?: Customer.AddOrUpdateParams
  tabActiveKey?: string
  close?: () => void
  /**刷新列表 */
  reload?: () => void
}

export default forwardRef(({ trigger, info, draft, tabActiveKey, close, reload }: IProps, ref: any) => {
  const intl = useIntl()
  const label = useClientLabel()
  const [failed, setFailed] = useState(false)
  const profileRef = useRef<FormInstance<Customer.AddOrUpdateParams>>(null)
  const [tradeAccountNum, setTradeAccountNum] = useState(0)
  const id = info?.id
  const isAdd = !id
  const [clientInfo, setClientInfo] = useState({} as Customer.ListItem)
  const modalRef = useRef<any>()

  const tabList = [
    {
      label: intl.formatMessage({ id: 'mt.gailan' }),
      key: 'Overview',
      icon: 'qiehuan-gailan',
      component: Overview,
      ref: useRef(),
      hidden: isAdd
    },
    {
      label: (
        <div>
          {intl.formatMessage({ id: 'mt.jiaoyizhanghu' })}
          {tradeAccountNum ? `(${tradeAccountNum})` : ''}
        </div>
      ),
      key: 'TradeAccount',
      icon: 'qiehuan-jiaoyizhanghao',
      component: TradeAccount,
      ref: useRef(),
      hidden: isAdd
    },
    {
      label: intl.formatMessage({ id: 'mt.zhanghuxinxi' }),
      key: 'AccountInfo',
      icon: 'qiehuan-zhanghuxinxi',
      component: AccountInfo,
      ref: profileRef
    },
    {
      label: intl.formatMessage({ id: 'mt.yinhangka' }),
      key: 'BankCard',
      icon: 'yinhangka',
      component: BankCard,
      ref: useRef(),
      hidden: isAdd
    }
  ].filter((v) => !v.hidden)
  const [selectedTab, setSelectedTab] = useState<string>()
  const activeKey = isAdd ? 'AccountInfo' : selectedTab || tabActiveKey || 'Overview'

  const [visited, setVisited] = useState<string[]>([])
  useEffect(() => {
    if (id && activeKey) setVisited((values) => (values.includes(activeKey) ? values : [...values, activeKey]))
  }, [id, activeKey])
  const ready = isAdd || (clientInfo.id === id && !failed)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setFailed(false)
    setTradeAccountNum(0)
    if (id) {
      getClientDetail({ id })
        .then((res) => {
          if (!active) return
          if (res.success && res.data?.id === id) {
            setClientInfo(res.data)
            setTradeAccountNum(res.data.accountList?.length || 0)
          } else setFailed(true)
        })
        .catch(() => {
          if (active) setFailed(true)
        })
    }
    return () => {
      active = false
    }
  }, [id, revision])

  useImperativeHandle(ref, () => {
    return modalRef.current
  })

  return (
    <Modal
      trigger={trigger}
      ref={modalRef}
      title={
        <div>
          {isAdd ? (
            <FormattedMessage id="mt.xinzhengkehu" />
          ) : (
            <span className="text-primary text-base font-semibold">
              <FormattedMessage id="mt.kehu" />
              <span className="text-sm text-primary pl-3">{info?.userInfo?.email}</span>
            </span>
          )}
        </div>
      }
      onFinish={async () => {
        if (!ready || activeKey !== 'AccountInfo' || !profileRef.current) return false
        const form = await profileRef.current.validateFields().catch(() => undefined)
        if (!form) return false
        const {
          email,
          phone,
          phoneAreaCode,
          address,
          clientGroupId,
          clientType,
          name,
          realName,
          country,
          language,
          birthday,
          sex,
          remark,
          profile
        } = form
        const values: Customer.AddOrUpdateParams = {
          id,
          address,
          clientGroupId,
          clientType,
          name: name || undefined,
          realName: clientInfo.isKycAuth ? undefined : realName,
          country,
          language: language || undefined,
          birthday: birthday ? birthday + ' 00:00:00' : undefined,
          sex: sex === 1 || sex === 2 ? sex : undefined,
          remark,
          profile,
          email: email && email !== clientInfo.userInfo?.email ? email : undefined,
          phone: phone && phone !== clientInfo.userInfo?.phone ? phone : undefined,
          phoneAreaCode: phone && phone !== clientInfo.userInfo?.phone ? phoneAreaCode : undefined
        }
        if (isAdd && form.password) values.password = md5(form.password)
        const res = await (isAdd ? addClient : updateClient)(values)
        if (res.success) {
          message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
          reload?.()
        }
        return !!res.success
      }}
      tabList={tabList}
      tabActiveKey={activeKey}
      onChangeTab={(activeKey) => {
        setSelectedTab(activeKey)
      }}
      afterClose={() => {
        setVisited([])
        setSelectedTab(undefined)
        close?.()
        modalRef?.current?.close()
        setClientInfo({})
      }}
      hiddenSubmitter={!ready || activeKey !== 'AccountInfo'}
    >
      {!ready && (failed ? <Alert type="error" message={label('loadFailed')} /> : <Spin />)}
      {ready && !isAdd && ['Overview', 'TradeAccount'].includes(activeKey) && (
        <div className="mb-4">
          {(() => {
            const openCheck = canOpenTradeAccountForClient(clientInfo)
            return (
              <Tooltip title={openCheck.allowed ? undefined : openCheck.reason}>
                <span>
                  <AddOrEditModalForm
                    client={clientInfo}
                    reload={() => {
                      setRevision((v) => v + 1)
                      reload?.()
                    }}
                  />
                </span>
              </Tooltip>
            )
          })()}
        </div>
      )}
      {ready &&
        tabList.map((item: any) => {
          if (activeKey !== item.key && !visited.includes(item.key)) return null
          const Component = item.component
          return (
            <Hidden show={activeKey === item.key} key={(id || 'new') + item.key}>
              <Component
                ref={item.ref}
                initialValues={clientInfo}
                draft={draft}
                getTotal={(total: number) => {
                  if (item.key === 'TradeAccount' && Number.isFinite(total)) {
                    setTradeAccountNum(total)
                  }
                }}
              />
            </Hidden>
          )
        })}
    </Modal>
  )
})
