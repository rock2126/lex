import { FormattedMessage, history, useIntl, useLocation, useParams } from '@umijs/max'
import { useRequest } from 'ahooks'
import { message, Modal, Spin } from 'antd'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { SaveButton } from '@/components/Base/Button'
import Hidden from '@/components/Base/Hidden'
import Iconfont from '@/components/Base/Iconfont'
import useCheckTabsForm from '@/hooks/useCheckTabsForm'
import { getEmailTemplateDetail, getEmailTemplateList, submitEmailTemplate, updateSwitch } from '@/services/api/email/emailTemplate'

import TemplateLanguages from '../../../comp/TemplateLanguages'
import { findConflictingEnabledTemplates } from '../../../comp/templateRules'
import BaseConfig from './form/BaseConfig'

export default function Add() {
  const [isPending, startTransition] = useTransition() // 切换内容，不阻塞渲染，提高整体响应性
  const intl = useIntl()
  const uploadIconRef = useRef<any>(null)
  const [saveLoading, setSaveLoading] = useState(false)
  const [activeKey, setActiveKey] = useState('BaseConfig')
  const { pathname } = useLocation()
  const isDepositChannel = pathname.indexOf('payment/deposit-channel') !== -1

  const tabList = [
    {
      label: intl.formatMessage({ id: 'mt.jichuxinxi' }),
      key: 'BaseConfig',
      icon: 'qiehuan-gailan',
      component: BaseConfig,
      ref: useRef()
    },
    {
      label: intl.formatMessage({ id: 'mt.guojihuapeizhi' }),
      key: 'Lanage',
      icon: 'zhanghujieshao',
      component: TemplateLanguages,
      ref: useRef()
    }
  ]

  const params = useParams()
  const id = params.id
  const isAdd = !id

  // 批量提交表单
  const { checkForm } = useCheckTabsForm({
    tabList,
    setActiveKey
  })

  const { loading, data, run } = useRequest(getEmailTemplateDetail, { manual: true })
  const info = data?.data || {}

  useEffect(() => {
    if (id) {
      run({ id })
    }
  }, [id])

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
      pageTitle={<>{isAdd ? <FormattedMessage id="mt.xinjianyoujianmuban" /> : <FormattedMessage id="mt.bianjiyoujianmuban" />}</>}
      renderRight={() => (
        <SaveButton
          onClick={async () => {
            const formData = (await checkForm()) as
              | (EmailTemplate.SubmitEmailTemplateParams & {
                  templateLanguageAddDTOList?: EmailTemplate.TemplateLanguageAddDTOListItem[]
                })
              | false

            if (formData) {
              const { templateLanguageAddDTOList, ...restParams } = formData
              const values: EmailTemplate.SubmitEmailTemplateParams = {
                ...restParams,
                templateLanguageAddDTOList: templateLanguageAddDTOList?.map((item) => ({
                  ...item,
                  content: encodeURIComponent(item.content || '')
                })),
                id: id ? (id as unknown as number) : undefined
              }

              const persist = async (conflicts: EmailTemplate.EmailTemplateListItem[]) => {
                setSaveLoading(true)
                try {
                  for (const item of conflicts) {
                    if (item.id === undefined) continue
                    const disableRes = await updateSwitch({ id: item.id, sendSwitch: false })
                    if (!disableRes?.success) {
                      message.error(disableRes?.message || '停用旧模板失败')
                      return
                    }
                  }
                  const res = await submitEmailTemplate(values)
                  if (res?.success) {
                    message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
                    history.back()
                  }
                } finally {
                  setSaveLoading(false)
                }
              }

              if (values.sendSwitch && values.code) {
                setSaveLoading(true)
                const listRes = await getEmailTemplateList({ current: 1, size: 200, code: values.code })
                setSaveLoading(false)
                if (!listRes?.success) {
                  message.error(listRes?.message || '校验同类型模板失败')
                  return
                }
                const conflicts = findConflictingEnabledTemplates(listRes.data?.records || [], { id, code: values.code }, 'email')
                if (conflicts.length > 0) {
                  const isZh = intl.locale.startsWith('zh')
                  Modal.confirm({
                    title: isZh
                      ? '该类型已存在有效的邮件模板，是否替换？'
                      : 'An active email template already exists for this type. Replace it?',
                    content: isZh
                      ? `确认后将停用原有模板（${conflicts.map((item) => item.title || item.id).join('、')}）并保存当前模板。`
                      : `Confirming will disable (${conflicts.map((item) => item.title || item.id).join(', ')}) and save this template.`,
                    onOk: () => persist(conflicts)
                  })
                  return
                }
              }

              await persist([])
            }
          }}
          loading={saveLoading}
          disabled={loading || (!isAdd && !info.id)}
        />
      )}
      pageBgColorMode="white"
      contentStyle={{ paddingTop: 57 }}
      onChangeTab={(activeKey) => {
        startTransition(() => {
          setActiveKey(activeKey)
        })
      }}
      tabActiveKey={activeKey}
    >
      <Spin spinning={loading}>
        <div className="flex items-start">
          <div className="mr-[60px]">{IconDom}</div>
          <div className="w-[80%]">
            {tabList.map((item: any, idx) => {
              const Component = item.component
              return (
                <Hidden show={activeKey === item.key} key={idx}>
                  {useMemo(() => {
                    return (
                      <Component
                        ref={item.ref}
                        email={true}
                        initialValues={{
                          ...info
                        }}
                      />
                    )
                  }, [info])}
                </Hidden>
              )
            })}
          </div>
        </div>
      </Spin>
    </PageContainer>
  )
}
