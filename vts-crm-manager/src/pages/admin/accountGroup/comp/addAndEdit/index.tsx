import { FormattedMessage, useIntl, useLocation, useParams } from '@umijs/max'
import { useRequest } from 'ahooks'
import { message, Spin } from 'antd'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { SaveButton } from '@/components/Base/Button'
import Hidden from '@/components/Base/Hidden'
import Iconfont from '@/components/Base/Iconfont'
import useCheckTabsForm from '@/hooks/useCheckTabsForm'
import { validateAccountGroupExpiry, validateMarginCallAndStopOut } from '@/pages/admin/accountGroup/rules'
import { addAccountGroup, getAccountGroupDetail, updateAccountGroup } from '@/services/api/tradeCore/accountGroup'
import { push } from '@/utils/navigator'

import AccountIntro from './form/AccountIntro'
import Fee from './form/Fee'
import PrePay from './form/PrePay'
import Regular from './form/Regular'
import Symbol from './form/Symbol/index'

export default function AddAndEdit() {
  const [isPending, startTransition] = useTransition() // 切换内容，不阻塞渲染，提高整体响应性
  const intl = useIntl()
  const uploadIconRef = useRef<any>(null)
  const [saveLoading, setSaveLoading] = useState(false)

  const [activeKey, setActiveKey] = useState('Regular')
  const params = useParams()
  const { pathname } = useLocation()
  const id = params.id
  const isAdd = !id
  const isDemoAccount = pathname?.indexOf('/account-group/demo') !== -1 // 模拟账户

  const tabList = [
    {
      label: intl.formatMessage({ id: 'mt.changgui' }),
      key: 'Regular',
      icon: 'qiehuan-changgui',
      component: Regular,
      ref: useRef()
    },
    {
      label: intl.formatMessage({ id: 'mt.yufukuan' }),
      key: 'PrePay',
      icon: 'qiehuan-yufukuan',
      component: PrePay,
      ref: useRef()
    },
    {
      label: intl.formatMessage({ id: 'mt.symbol' }),
      key: 'Symbol',
      icon: 'qiehuan-jiaoyibizhong',
      component: Symbol,
      ref: useRef(),
      hidden: isAdd
    },
    {
      label: intl.formatMessage({ id: 'mt.shouxufei' }),
      key: 'Fee',
      icon: 'shouxufei',
      component: Fee,
      ref: useRef()
    },
    {
      label: intl.formatMessage({ id: 'mt.zhanghujieshao' }),
      key: 'AccountIntro',
      icon: 'zhanghujieshao',
      component: AccountIntro,
      ref: useRef()
    }
  ].filter((item) => !item.hidden)

  // 批量提交表单
  const { checkForm } = useCheckTabsForm({
    tabList,
    setActiveKey
  })

  const { loading, data, run } = useRequest(getAccountGroupDetail, { manual: true })
  const info = data?.data || {}

  useEffect(() => {
    if (id) {
      run({ id })
    }
  }, [id])

  const isFullScreen = ['Symbol', 'Fee'].includes(activeKey)

  const activeIcon = tabList.find((item) => item.key === activeKey)?.icon as string
  const IconDom = (
    <div className="border-gray-150 border-[2px] rounded-full w-[125px] h-[125px] flex items-center justify-center">
      <Iconfont name={activeIcon} width={40} height={40} />
    </div>
  )

  return (
    <PageContainer
      tabList={tabList}
      showBack
      pageTitle={isAdd ? <FormattedMessage id="mt.addAccount" /> : <FormattedMessage id="mt.editAccount" />}
      renderRight={() => (
        <>
          {['Regular', 'PrePay', 'Fee', 'AccountIntro'].includes(activeKey) && (
            <SaveButton
              onClick={async () => {
                // 校验表单
                const formData = (await checkForm()) as AccountGroup.SubmitAccountGroupParams

                // 表单校验成功
                if (formData) {
                  const mcCheck = validateMarginCallAndStopOut(formData.addAdvanceCharge, formData.compelCloseRatio)
                  if (!mcCheck.valid) {
                    message.error(mcCheck.error)
                    setActiveKey('PrePay')
                    return
                  }
                  const rootType = formData.rootType || (isDemoAccount ? 'Demo' : 'Real')
                  const expiryCheck = validateAccountGroupExpiry({
                    rootType,
                    expiryDays: formData.expiryDays,
                    expiryBasis: formData.expiryBasis,
                    contestStartTime: formData.contestStartTime,
                    contestEndTime: formData.contestEndTime
                  })
                  if (!expiryCheck.valid) {
                    message.error(expiryCheck.error)
                    setActiveKey('Regular')
                    return
                  }

                  const values = {
                    ...formData,
                    id: info?.id,
                    rootType,
                    isSimulate: rootType === 'Demo',
                    enableHoldingFee: formData.feeMode === 'HOLDING',
                    synopsis: formData.synopsis ? JSON.stringify(formData.synopsis) : ''
                  } as AccountGroup.SubmitAccountGroupParams

                  console.log('checkForm Success', values)

                  setSaveLoading(true)
                  const reqFn = isAdd ? addAccountGroup : updateAccountGroup
                  const res = await reqFn(values)
                  if (res.success) {
                    message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
                    push(isDemoAccount ? '/account-group/demo' : '/account-group/real')
                  }
                  setSaveLoading(false)
                }
              }}
              loading={saveLoading}
            />
          )}
        </>
      )}
      pageBgColorMode="white"
      contentStyle={{ paddingTop: isFullScreen ? 20 : 57, paddingInline: isFullScreen ? 40 : 83 }}
      onChangeTab={(activeKey) => {
        startTransition(() => {
          setActiveKey(activeKey)
        })
      }}
      tabActiveKey={activeKey}
    >
      <Spin spinning={loading}>
        <div className="flex items-start">
          {!isFullScreen && <div className="mr-[60px]">{IconDom}</div>}
          <div style={{ width: isFullScreen ? '100%' : '75%' }}>
            {tabList.map((item: any, idx) => {
              const Component = item.component
              return (
                <Hidden show={activeKey === item.key} key={idx}>
                  {useMemo(
                    () => (
                      <Component ref={item.ref} initialValues={info} />
                    ),
                    [info]
                  )}
                </Hidden>
              )
            })}
          </div>
        </div>
      </Spin>
    </PageContainer>
  )
}
