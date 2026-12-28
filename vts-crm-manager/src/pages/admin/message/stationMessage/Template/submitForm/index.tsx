import { FormattedMessage, history, useIntl, useParams } from '@umijs/max'
import { useRequest } from 'ahooks'
import { message, Modal, Spin } from 'antd'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { SaveButton } from '@/components/Base/Button'
import Hidden from '@/components/Base/Hidden'
import Iconfont from '@/components/Base/Iconfont'
import useCheckTabsForm from '@/hooks/useCheckTabsForm'
import {
  getMessageTemplateDetail,
  getMessageTemplateList,
  submitMessageTemplate,
  updateSwitch
} from '@/services/api/message/messageTemplate'

import TemplateLanguages from '../../../comp/TemplateLanguages'
import { findConflictingEnabledTemplates, validatePushChannelsAndPosition } from '../../../comp/templateRules'
import BaseConfig from './form/BaseConfig'

export default function Add() {
  const [isPending, startTransition] = useTransition()
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const [saveLoading, setSaveLoading] = useState(false)
  const [activeKey, setActiveKey] = useState('BaseConfig')
  void isPending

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

  const { loading, data, run } = useRequest(getMessageTemplateDetail, { manual: true })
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
      pageTitle={<>{isAdd ? <FormattedMessage id="mt.xinjianzhanneixinmu" /> : <FormattedMessage id="mt.bianjizhanneixinmu" />}</>}
      renderRight={() => (
        <SaveButton
          onClick={async () => {
            const formData = (await checkForm()) as MessageTemplate.SubmitMessageTemplateParams | false
            if (!formData) return

            const english = formData.messageTemplateLanguageDTOList?.find((item) => item.language === 'en-US')
            const check = validatePushChannelsAndPosition(
              formData.publishChannels,
              formData.pushPosition,
              formData.sendSwitch,
              english?.title,
              english?.content
            )
            if (!check.valid) {
              message.error(
                isZh
                  ? '请至少选择一个发布渠道与推送位置，且启用模板时英文标题和内容不能为空'
                  : 'Select at least one channel and push position, and fill English title/content when enabled'
              )
              return
            }

            const values: MessageTemplate.SubmitMessageTemplateParams = {
              ...formData,
              id: id || undefined
            }

            const persist = async (conflicts: MessageTemplate.MessageTemplateListItem[]) => {
              setSaveLoading(true)
              try {
                for (const item of conflicts) {
                  if (item.id === undefined) continue
                  const disableRes = await updateSwitch({ id: item.id, sendSwitch: false })
                  if (!disableRes?.success) {
                    message.error(disableRes?.message || (isZh ? '停用旧模板失败' : 'Failed to disable existing template'))
                    return
                  }
                }
                const res = await submitMessageTemplate(values)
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
              const listRes = await getMessageTemplateList({ current: 1, size: 200 })
              setSaveLoading(false)
              if (!listRes?.success) {
                message.error(listRes?.message || (isZh ? '校验同场景模板失败' : 'Failed to verify active scene templates'))
                return
              }
              const conflicts = findConflictingEnabledTemplates(listRes.data?.records || [], { id, code: values.code }, 'station')
              if (conflicts.length > 0) {
                Modal.confirm({
                  title: isZh
                    ? '该发送场景已存在启用的站内信模板，是否替换？'
                    : 'An active template already exists for this scene. Replace it?',
                  content: isZh
                    ? `确认后将停用原有模板（${conflicts.map((item) => item.title || item.id).join('、')}）并保存当前模板。`
                    : `Confirming will disable (${conflicts.map((item) => item.title || item.id).join(', ')}) and save this template.`,
                  onOk: () => persist(conflicts)
                })
                return
              }
            }

            await persist([])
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
                        email={false}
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
