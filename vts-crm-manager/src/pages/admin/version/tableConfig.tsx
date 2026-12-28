import { ProColumns, ProFormSwitch } from '@ant-design/pro-components'
import { FormattedMessage, getIntl, getLocale } from '@umijs/max'
import { Space, Tag } from 'antd'
import { useState } from 'react'

import { getEnum } from '@/constants/enum'
import { updateABSwitch } from '@/services/api/version'
import { message } from '@/utils/message'

const LABELS = {
  'zh-CN': {
    pushStatus: '推送状态',
    pushTime: '推送时间',
    forceBadge: '强制更新',
    promptBadge: '普通更新',
    silentBadge: '不提示',
    pushed: '已推送',
    pending: '待推送',
    deleted: '已删除'
  },
  'zh-TW': {
    pushStatus: '推送狀態',
    pushTime: '推送時間',
    forceBadge: '強制更新',
    promptBadge: '普通更新',
    silentBadge: '不提示',
    pushed: '已推送',
    pending: '待推送',
    deleted: '已刪除'
  },
  'en-US': {
    pushStatus: 'Push Status',
    pushTime: 'Push Time',
    forceBadge: 'Force Update',
    promptBadge: 'Optional',
    silentBadge: 'Silent',
    pushed: 'Pushed',
    pending: 'Pending',
    deleted: 'Deleted'
  }
} as const

export const getColumns = (): ProColumns<Version.VersionItem>[] => {
  const [currentId, setCurrentId] = useState<string>('')
  const [loading, setLoading] = useState<boolean>(false)
  const locale = getLocale()
  const t = locale === 'en-US' ? LABELS['en-US'] : locale === 'zh-TW' ? LABELS['zh-TW'] : LABELS['zh-CN']

  return [
    {
      title: <FormattedMessage id="mt.mingcheng" />,
      dataIndex: 'name',
      hideInSearch: true,
      ellipsis: true,
      fixed: 'left',
      width: 130
    },
    {
      title: <FormattedMessage id="mt.pingtai" />,
      dataIndex: 'platform',
      hideInSearch: true,
      width: 110
    },
    {
      title: <FormattedMessage id="mt.banbenhao" />,
      dataIndex: 'versionNumber',
      hideInSearch: true,
      width: 170,
      render: (_, record) => (
        <Space size={6}>
          <span>{record.versionNumber ? `V${record.versionNumber}` : '--'}</span>
          {record.status === 'mandatory_update' && <Tag color="error">{t.forceBadge}</Tag>}
        </Space>
      )
    },
    {
      title: <FormattedMessage id="mt.qudaohao" />,
      dataIndex: 'channelNumber',
      hideInSearch: true,
      width: 110
    },
    {
      title: <FormattedMessage id="mt.shebei" />,
      dataIndex: 'device',
      hideInSearch: true,
      width: 100,
      valueEnum: getEnum().Enum.VersionDevice
    },
    {
      title: <FormattedMessage id="mt.zhuangtai" />,
      dataIndex: 'status',
      hideInSearch: true,
      width: 120,
      render: (_, record) => {
        if (record.status === 'mandatory_update') return <Tag color="error">{t.forceBadge}</Tag>
        if (record.status === 'no_update_prompt') return <Tag color="default">{t.silentBadge}</Tag>
        return <Tag color="processing">{t.promptBadge}</Tag>
      }
    },
    {
      title: t.pushStatus,
      dataIndex: 'pushStatus',
      hideInSearch: true,
      width: 100,
      render: (_, record) => {
        if (record.pushStatus === 'pending') return <Tag color="warning">{t.pending}</Tag>
        if (record.pushStatus === 'deleted') return <Tag color="default">{t.deleted}</Tag>
        return <Tag color="success">{t.pushed}</Tag>
      }
    },
    {
      title: t.pushTime,
      dataIndex: 'pushTime',
      hideInSearch: true,
      width: 180,
      renderText: (text: string | undefined) => text || '--'
    },
    {
      title: <FormattedMessage id="mt.gengxinneirong" />,
      dataIndex: 'updateContent',
      hideInSearch: true,
      ellipsis: true,
      width: 160
    },
    {
      title: <FormattedMessage id="mt.xiazaidizhi" />,
      dataIndex: 'downloadUrl',
      hideInSearch: true,
      ellipsis: true,
      width: 150
    },
    {
      title: <FormattedMessage id="mt.pingbiquyu" />,
      dataIndex: 'blockedRegionsName',
      hideInSearch: true,
      ellipsis: true,
      width: 140
    },
    {
      title: <FormattedMessage id="mt.kaiqiweibmain" />,
      dataIndex: 'abControl',
      hideInSearch: true,
      width: 110,
      render: (_, record, _index, action) => {
        const isActive = Boolean(record.abControl)
        const recordId = String(record.id ?? '')
        return (
          <ProFormSwitch
            noStyle
            fieldProps={{
              checked: isActive,
              loading: recordId === currentId && loading,
              onChange: () => {
                setLoading(true)
                setCurrentId(recordId)
                updateABSwitch({
                  abControl: !isActive,
                  id: recordId
                })
                  .then((res) => {
                    if (res.success) {
                      action?.reload()
                      message.info(getIntl().formatMessage({ id: 'common.opSuccess' }))
                    }
                  })
                  .finally(() => {
                    setTimeout(() => {
                      setLoading(false)
                    }, 300)
                  })
              }
            }}
          />
        )
      }
    },
    {
      title: <FormattedMessage id="mt.beizhu" />,
      dataIndex: 'remark',
      hideInSearch: true,
      ellipsis: true,
      width: 120
    },
    {
      title: <FormattedMessage id="mt.chuangjianzhe" />,
      dataIndex: 'createdUser',
      hideInSearch: true,
      width: 110
    },
    {
      title: <FormattedMessage id="mt.gengxinshijian" />,
      dataIndex: 'updateTime',
      hideInSearch: true,
      width: 180
    }
  ]
}
