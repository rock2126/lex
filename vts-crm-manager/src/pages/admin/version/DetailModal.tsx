import { CloseOutlined, DownloadOutlined } from '@ant-design/icons'
import { getLocale } from '@umijs/max'
import { Alert, Button, Card, Descriptions, Modal, Space, Tabs, Tag, Typography } from 'antd'
import { useState } from 'react'

import AnalyticsPanel from './AnalyticsPanel'

type DetailModalProps = {
  open: boolean
  record?: Version.VersionItem
  versions: readonly Version.VersionItem[]
  onClose: () => void
  onOpenPush?: (record: Version.VersionItem) => void
}

const COPY = {
  'zh-CN': {
    title: '版本详情',
    basicTab: '基本信息',
    statsTab: '数据统计',
    versionId: '版本 ID',
    versionNumber: '版本号',
    client: '客户端',
    updateType: '更新类型',
    pushStatus: '推送状态',
    pushTime: '推送时间',
    operator: '操作人',
    updateTime: '最后编辑时间',
    downloadUrl: '安装包 / 下载地址',
    updateContent: '版本说明',
    remark: '备注',
    forceTag: '强制更新',
    promptTag: '普通更新',
    silentTag: '不提示更新',
    statusPushed: '已推送',
    statusPending: '待推送',
    statusDeleted: '已删除',
    previewTitle: '客户端弹窗效果预览',
    previewForceHint: '强制更新：无关闭按钮，用户必须升级后方可继续使用 App。',
    previewNormalHint: '普通更新：有关闭按钮，用户可选择稍后再更新。',
    updateNowBtn: '立即更新',
    laterBtn: '下次更新',
    pushNowAction: '推送设置'
  },
  'zh-TW': {
    title: '版本詳情',
    basicTab: '基本資訊',
    statsTab: '數據統計',
    versionId: '版本 ID',
    versionNumber: '版本號',
    client: '用戶端',
    updateType: '更新類型',
    pushStatus: '推送狀態',
    pushTime: '推送時間',
    operator: '操作人',
    updateTime: '最後編輯時間',
    downloadUrl: '安裝包 / 下載地址',
    updateContent: '版本說明',
    remark: '備註',
    forceTag: '強制更新',
    promptTag: '普通更新',
    silentTag: '不提示更新',
    statusPushed: '已推送',
    statusPending: '待推送',
    statusDeleted: '已刪除',
    previewTitle: '用戶端彈窗效果預覽',
    previewForceHint: '強制更新：無關閉按鈕，用戶必須升級後方可繼續使用 App。',
    previewNormalHint: '普通更新：有關閉按鈕，用戶可選擇稍後再更新。',
    updateNowBtn: '立即更新',
    laterBtn: '下次更新',
    pushNowAction: '推送設定'
  },
  'en-US': {
    title: 'Version Details',
    basicTab: 'Basic Info',
    statsTab: 'Analytics',
    versionId: 'Version ID',
    versionNumber: 'Version',
    client: 'Client',
    updateType: 'Update Type',
    pushStatus: 'Push Status',
    pushTime: 'Push Time',
    operator: 'Operator',
    updateTime: 'Last Updated',
    downloadUrl: 'Package / Download URL',
    updateContent: 'Release Notes',
    remark: 'Remark',
    forceTag: 'Force Update',
    promptTag: 'Optional Update',
    silentTag: 'Silent',
    statusPushed: 'Pushed',
    statusPending: 'Pending',
    statusDeleted: 'Deleted',
    previewTitle: 'Client Modal Preview',
    previewForceHint: 'Force Update: no close button; user must upgrade to continue.',
    previewNormalHint: 'Optional Update: close button available so user can update later.',
    updateNowBtn: 'Update Now',
    laterBtn: 'Later',
    pushNowAction: 'Push Settings'
  }
} as const

export default function DetailModal({ open, record, versions, onClose, onOpenPush }: DetailModalProps) {
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const [activeTab, setActiveTab] = useState<string>('basic')

  if (!record) return null

  const isForce = record.status === 'mandatory_update'
  const isSilent = record.status === 'no_update_prompt'
  const pushStatusLabel =
    record.pushStatus === 'pending' ? t.statusPending : record.pushStatus === 'deleted' ? t.statusDeleted : t.statusPushed
  const pushStatusColor = record.pushStatus === 'pending' ? 'warning' : record.pushStatus === 'deleted' ? 'default' : 'success'

  return (
    <Modal
      open={open}
      title={
        <Space>
          <span>{t.title}</span>
          {record.versionNumber && <Tag color="blue">V{record.versionNumber}</Tag>}
          {isForce && <Tag color="error">{t.forceTag}</Tag>}
        </Space>
      }
      width={920}
      onCancel={onClose}
      footer={
        <Space>
          {record.pushStatus !== 'deleted' && onOpenPush && (
            <Button type="primary" onClick={() => onOpenPush(record)}>
              {t.pushNowAction}
            </Button>
          )}
          <Button onClick={onClose}>OK</Button>
        </Space>
      }
      destroyOnClose
    >
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'basic',
            label: t.basicTab,
            children: (
              <div className="space-y-4">
                <Descriptions
                  bordered
                  size="small"
                  column={2}
                  items={[
                    { key: 'id', label: t.versionId, children: String(record.versionId ?? record.id ?? '--') },
                    { key: 'ver', label: t.versionNumber, children: record.versionNumber ? `V${record.versionNumber}` : '--' },
                    { key: 'device', label: t.client, children: record.device ? record.device.toUpperCase() : '--' },
                    {
                      key: 'type',
                      label: t.updateType,
                      children: (
                        <Tag color={isForce ? 'error' : isSilent ? 'default' : 'processing'}>
                          {isForce ? t.forceTag : isSilent ? t.silentTag : t.promptTag}
                        </Tag>
                      )
                    },
                    {
                      key: 'pushStatus',
                      label: t.pushStatus,
                      children: <Tag color={pushStatusColor}>{pushStatusLabel}</Tag>
                    },
                    { key: 'pushTime', label: t.pushTime, children: record.pushTime || '--' },
                    { key: 'operator', label: t.operator, children: record.updatedUser || record.createdUser || '--' },
                    { key: 'updateTime', label: t.updateTime, children: record.updateTime || '--' },
                    {
                      key: 'download',
                      label: t.downloadUrl,
                      span: 2,
                      children: record.downloadUrl ? (
                        <Space>
                          <Typography.Link href={record.downloadUrl} target="_blank" rel="noopener noreferrer">
                            <DownloadOutlined className="mr-1" />
                            {record.downloadUrl}
                          </Typography.Link>
                        </Space>
                      ) : (
                        '--'
                      )
                    },
                    {
                      key: 'content',
                      label: t.updateContent,
                      span: 2,
                      children: <div className="whitespace-pre-wrap">{record.updateContent || '--'}</div>
                    },
                    {
                      key: 'remark',
                      label: t.remark,
                      span: 2,
                      children: record.remark || '--'
                    }
                  ]}
                />

                {!isSilent && (
                  <Card size="small" title={t.previewTitle}>
                    <Alert
                      type={isForce ? 'error' : 'info'}
                      showIcon
                      className="mb-3"
                      message={isForce ? t.previewForceHint : t.previewNormalHint}
                    />
                    <div className="max-w-[340px] mx-auto border border-gray-200 rounded-lg p-4 shadow-sm bg-white">
                      <div className="flex items-center justify-between mb-2">
                        <Typography.Text strong>
                          {record.name || 'App'} V{record.versionNumber || '1.0.0'}
                        </Typography.Text>
                        {!isForce && <CloseOutlined className="text-gray-400" />}
                      </div>
                      <div className="text-xs text-gray-600 whitespace-pre-wrap mb-4 max-h-28 overflow-y-auto">
                        {record.updateContent || '--'}
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        {!isForce && <Button size="small">{t.laterBtn}</Button>}
                        <Button size="small" type="primary" danger={isForce}>
                          {t.updateNowBtn}
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            )
          },
          {
            key: 'stats',
            label: t.statsTab,
            children: <AnalyticsPanel versions={versions} focusVersion={record} compact />
          }
        ]}
      />
    </Modal>
  )
}
