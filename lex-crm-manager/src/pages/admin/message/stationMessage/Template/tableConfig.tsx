import { ProColumns, ProFormSwitch } from '@ant-design/pro-components'
import { FormattedMessage, getIntl, useIntl } from '@umijs/max'
import { message, Modal, Space, Tag } from 'antd'
import { useState } from 'react'

import { getEnum, ILanguage, LanguageMap } from '@/constants/enum'
import { getMessageTemplateCode } from '@/services/api/common'
import { getMessageTemplateList, updateSwitch } from '@/services/api/message/messageTemplate'

import {
  findConflictingEnabledTemplates,
  findStationScene,
  getStationSceneLabel,
  type PushPosition,
  STATION_SCENE_CATALOG
} from '../../comp/templateRules'

const PUSH_POSITION_LABELS: Record<PushPosition, { zh: string; en: string }> = {
  MESSAGE_CENTER_ONLY: { zh: '仅消息中心', en: 'Message Center Only' },
  APP_PUSH_ONLY: { zh: '仅 APP 通知栏', en: 'APP Notification Only' },
  BOTH: { zh: '消息中心 + APP 推送', en: 'Message Center + APP Push' }
}

const CATEGORY_LABELS: Record<string, { zh: string; en: string; color: string }> = {
  SYSTEM: { zh: '系统消息', en: 'System', color: 'blue' },
  ANNOUNCEMENT: { zh: '服务公告', en: 'Announcement', color: 'purple' },
  TRADE: { zh: '交易通知', en: 'Trade', color: 'geekblue' }
}

export const getColumns = (canEdit: boolean): ProColumns<MessageTemplate.MessageTemplateListItem>[] => {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const [current, setCurrent] = useState({} as MessageTemplate.MessageTemplateListItem)
  const [loading, setLoading] = useState(false)

  const executeToggle = async (
    record: MessageTemplate.MessageTemplateListItem,
    nextState: boolean,
    conflicts: MessageTemplate.MessageTemplateListItem[],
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
          message.error(disableRes?.message || (isZh ? '停用旧模板失败，已中止替换' : 'Failed to disable existing scene template'))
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
      title: <FormattedMessage id="mt.mubanmingcheng" />,
      dataIndex: 'title',
      hideInSearch: true,
      ellipsis: true,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      fixed: 'left',
      width: 170
    },
    {
      title: isZh ? '模板类型' : 'Category',
      dataIndex: 'sceneCategory',
      hideInSearch: true,
      width: 110,
      render: (_, record) => {
        const scene = findStationScene(record.code)
        const meta = CATEGORY_LABELS[scene?.category || 'SYSTEM']
        return <Tag color={meta.color}>{isZh ? meta.zh : meta.en}</Tag>
      }
    },
    {
      title: <FormattedMessage id="mt.xiaoxichufa" />,
      dataIndex: 'code',
      hideInSearch: true,
      ellipsis: true,
      copyable: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 180,
      renderText: (_, record) => getStationSceneLabel(record.code, intl.locale),
      className: '!pl-5'
    },
    {
      title: isZh ? '发布渠道' : 'Channels',
      dataIndex: 'publishChannels',
      hideInSearch: true,
      width: 140,
      render: (_, record) => {
        const channels = record.publishChannels?.length ? record.publishChannels : ['APP', 'WEB', 'PC']
        return (
          <Space size={4} wrap>
            {channels.map((ch) => (
              <Tag key={ch}>{ch}</Tag>
            ))}
          </Space>
        )
      }
    },
    {
      title: isZh ? '推送位置' : 'Push Position',
      dataIndex: 'pushPosition',
      hideInSearch: true,
      width: 160,
      renderText: (_, record) => {
        const pos = record.pushPosition || 'MESSAGE_CENTER_ONLY'
        const meta = PUSH_POSITION_LABELS[pos]
        return meta ? (isZh ? meta.zh : meta.en) : pos
      }
    },
    {
      title: <FormattedMessage id="mt.fasongfangshi" />,
      dataIndex: 'type',
      hideInSearch: true,
      ellipsis: false,
      copyable: false,
      fieldProps: {
        placeholder: ''
      },
      valueEnum: getEnum().Enum.MessageType,
      formItemProps: {
        label: ''
      },
      width: 120
    },
    {
      title: <FormattedMessage id="mt.yuyan" />,
      dataIndex: 'language',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 110,
      renderText(_text, record) {
        return record.language ? LanguageMap[record.language as ILanguage]?.label || record.language : '--'
      }
    },
    {
      title: <FormattedMessage id="mt.fasongkaiguan" />,
      dataIndex: 'sendSwitch',
      hideInSearch: true,
      ellipsis: false,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 110,
      renderText(_text, record, _index, action) {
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
                  const listRes = await getMessageTemplateList({ current: 1, size: 200 })
                  if (!listRes?.success) {
                    message.error(listRes?.message || (isZh ? '校验同场景模板失败' : 'Failed to verify active scene templates'))
                    return
                  }
                  const conflicts = findConflictingEnabledTemplates(listRes.data?.records || [], record, 'station')
                  if (conflicts.length > 0) {
                    setLoading(false)
                    Modal.confirm({
                      title: isZh
                        ? '该发送场景已存在启用的站内信模板，是否替换？'
                        : 'An active template already exists for this scene. Replace it?',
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
      hideInSearch: true,
      ellipsis: true,
      fieldProps: {
        placeholder: ''
      },
      formItemProps: {
        label: ''
      },
      width: 240
    },

    // 表单搜索项
    {
      dataIndex: 'title',
      filters: true,
      onFilter: true,
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[180px]',
        placeholder: intl.formatMessage({ id: 'mt.mubanmingcheng' })
      },
      colSize: 0.9
    },
    {
      dataIndex: 'code',
      filters: true,
      onFilter: true,
      hideInSearch: false,
      hideInTable: true,
      fieldProps: {
        className: '!w-[200px]',
        placeholder: intl.formatMessage({ id: 'mt.xiaoxichufa' })
      },
      colSize: 0.9,
      valueType: 'select',
      request: async () => {
        const res = await getMessageTemplateCode()
        const serverOptions = (res.data || []) as { label?: string; value?: string }[]
        const merged = new Map<string, { label: string; value: string }>()
        for (const item of serverOptions) {
          if (item.value) merged.set(item.value, { label: item.label || item.value, value: item.value })
        }
        for (const scene of STATION_SCENE_CATALOG) {
          if (!merged.has(scene.code)) {
            merged.set(scene.code, { label: isZh ? scene.zh : scene.en, value: scene.code })
          }
        }
        return Array.from(merged.values())
      }
    }
  ]
}
