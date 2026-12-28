import { ProColumns, ProFormSwitch } from '@ant-design/pro-components'
import { FormattedMessage, getIntl, useIntl } from '@umijs/max'
import { message, Modal } from 'antd'
import { useState } from 'react'

import { getEnum, ILanguage, LanguageMap } from '@/constants/enum'
import { getMessageTemplateCode } from '@/services/api/common'
import { getEmailTemplateList, updateSwitch } from '@/services/api/email/emailTemplate'

import { findConflictingEnabledTemplates } from '../../comp/templateRules'

export const getColumns = (canEdit: boolean): ProColumns<EmailTemplate.EmailTemplateListItem>[] => {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const [current, setCurrent] = useState({} as EmailTemplate.EmailTemplateListItem)
  const [loading, setLoading] = useState(false)

  const executeToggle = async (
    record: EmailTemplate.EmailTemplateListItem,
    nextState: boolean,
    conflicts: EmailTemplate.EmailTemplateListItem[],
    reload?: () => void
  ) => {
    if (record.id === undefined) return
    setLoading(true)
    setCurrent(record)
    try {
      for (const item of conflicts) {
        if (item.id === undefined) continue
        const disableRes = await updateSwitch({ id: item.id, sendSwitch: false })
        if (!disableRes?.success) {
          message.error(disableRes?.message || (isZh ? '停用旧模板失败，已中止替换' : 'Failed to disable existing template'))
          return
        }
      }
      const res = await updateSwitch({ sendSwitch: nextState, id: record.id })
      if (res?.success) {
        reload?.()
        message.info(getIntl().formatMessage({ id: 'common.opSuccess' }))
      }
    } finally {
      setTimeout(() => {
        setLoading(false)
      }, 300)
    }
  }

  return [
    {
      title: <FormattedMessage id="mt.mubanmingcheng" />, // 与 antd 中基本相同，但是支持通过传入一个方法
      dataIndex: 'title',
      hideInSearch: true, // 在 table的查询表单 中隐藏
      ellipsis: true,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: '' // 去掉form label
      },
      fixed: 'left',
      width: 160
    },
    {
      title: <FormattedMessage id="mt.xiaoxichufa" />,
      dataIndex: 'code',
      hideInSearch: true, // 在 table的查询表单 中隐藏
      ellipsis: false,
      copyable: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: '' // 去掉form label
      },
      width: 140,
      valueType: 'select',
      request: async () => {
        const res = await getMessageTemplateCode()
        return res.data || []
      },
      className: '!pl-5'
    },
    {
      title: <FormattedMessage id="mt.fasongfangshi" />,
      dataIndex: 'type',
      hideInSearch: true, // 在 table的查询表单 中隐藏
      ellipsis: false,
      copyable: false,
      fieldProps: {
        placeholder: ''
      },
      valueEnum: getEnum().Enum.MessageType,
      formItemProps: {
        label: '' // 去掉form label
      },
      width: 120
    },
    {
      title: <FormattedMessage id="mt.yuyan" />,
      dataIndex: 'language',
      hideInSearch: true, // 在 table的查询表单 中隐藏
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: '' // 去掉form label
      },
      width: 120,
      renderText(text, record, index, action) {
        return record.language ? LanguageMap[record.language as ILanguage]?.label || record.language : '--'
      }
    },
    {
      title: <FormattedMessage id="mt.fasongkaiguan" />,
      dataIndex: 'sendSwitch',
      hideInSearch: true, // 在 table的查询表单 中隐藏
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: '' // 去掉form label
      },
      width: 120,
      renderText(text, record, index, action) {
        const isActive = record.sendSwitch
        return (
          <ProFormSwitch
            fieldProps={{
              checked: isActive,
              disabled: !canEdit || loading,
              loading: record.id === current?.id && loading,
              onChange: async () => {
                if (!canEdit || loading || record.id === undefined) return
                const nextState = !isActive
                if (!nextState) {
                  await executeToggle(record, false, [], () => action?.reload())
                  return
                }
                setLoading(true)
                setCurrent(record)
                try {
                  const listRes = await getEmailTemplateList({ current: 1, size: 200, code: record.code })
                  if (!listRes?.success) {
                    message.error(listRes?.message || (isZh ? '校验同类型模板状态失败' : 'Failed to verify active templates'))
                    return
                  }
                  const conflicts = findConflictingEnabledTemplates(listRes.data?.records || [], record, 'email')
                  if (conflicts.length > 0) {
                    setLoading(false)
                    Modal.confirm({
                      title: isZh
                        ? '该类型已存在有效的邮件模板，是否替换？'
                        : 'An active email template already exists for this type. Replace it?',
                      content: isZh
                        ? `确认后将停用原有模板（${conflicts.map((item) => item.title || item.id).join('、')}）并启用当前模板。`
                        : `Confirming will disable (${conflicts
                            .map((item) => item.title || item.id)
                            .join(', ')}) and enable this template.`,
                      onOk: () => executeToggle(record, true, conflicts, () => action?.reload())
                    })
                    return
                  }
                  await executeToggle(record, true, [], () => action?.reload())
                } finally {
                  setLoading(false)
                }
              }
            }}
          />
        )
      }
    },
    {
      title: <FormattedMessage id="mt.mubanmiaoshu" />,
      dataIndex: 'remark',
      hideInSearch: true, // 在 table的查询表单 中隐藏
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: '' // 去掉form label
      },
      width: 300
    },

    // 表单搜索项
    {
      dataIndex: 'title',
      filters: true, // 表头的筛选菜单项，当值为 true 时，自动使用 valueEnum 生成
      onFilter: true, //筛选表单，为 true 时使用 ProTable 自带的，为 false 时关闭本地筛选
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[180px]',
        placeholder: useIntl().formatMessage({ id: 'mt.mubanmingcheng' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'code',
      filters: true, // 表头的筛选菜单项，当值为 true 时，自动使用 valueEnum 生成
      onFilter: true, //筛选表单，为 true 时使用 ProTable 自带的，为 false 时关闭本地筛选
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[180px]',
        placeholder: useIntl().formatMessage({ id: 'mt.xiaoxichufa' })
      },
      colSize: 0.9,
      valueType: 'select',
      request: async () => {
        const res = await getMessageTemplateCode()
        return res.data || []
      }
    }
  ]
}
