import { BarChartOutlined, SendOutlined } from '@ant-design/icons'
import { FormattedMessage, getLocale } from '@umijs/max'
import { Collapse, Modal, Space } from 'antd'
import { useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import { deleteVersion, getVersionList } from '@/services/api/version'
import { message } from '@/utils/message'

import AnalyticsPanel from './AnalyticsPanel'
import DetailModal from './DetailModal'
import ModalForm, { type VersionModalRef } from './ModalForm'
import PushModal from './PushModal'
import { getColumns } from './tableConfig'

const COPY = {
  'zh-CN': {
    analyticsHeader: '版本覆盖率与用户更新进度统计',
    detailBtn: '详情',
    pushBtn: '推送',
    deleteBtn: '删除',
    deleteTitle: '确认删除更新版本',
    deleteDesc: '更新版本删除后，已更新用户不会回退，但新用户将不会再更新到该版本。',
    deleteSuccess: '删除成功',
    confirm: '确认删除',
    cancel: '取消'
  },
  'zh-TW': {
    analyticsHeader: '版本覆蓋率與用戶更新進度統計',
    detailBtn: '詳情',
    pushBtn: '推送',
    deleteBtn: '刪除',
    deleteTitle: '確認刪除更新版本',
    deleteDesc: '更新版本刪除後，已更新用戶不會回退，但新用戶將不會再更新到該版本。',
    deleteSuccess: '刪除成功',
    confirm: '確認刪除',
    cancel: '取消'
  },
  'en-US': {
    analyticsHeader: 'Version Coverage & User Update Progress',
    detailBtn: 'Details',
    pushBtn: 'Push',
    deleteBtn: 'Delete',
    deleteTitle: 'Confirm Version Deletion',
    deleteDesc: 'After deleting this version, already-updated users will not roll back, while new users will no longer update to it.',
    deleteSuccess: 'Deleted successfully',
    confirm: 'Delete',
    cancel: 'Cancel'
  }
} as const

export default function List() {
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const instanceRef = useRef<Instance>()
  const modalRef = useRef<VersionModalRef>(null)

  const [versions, setVersions] = useState<Version.VersionItem[]>([])
  const [modalInfo, setModalInfo] = useState<Version.VersionItem | undefined>(undefined)
  const [detailRecord, setDetailRecord] = useState<Version.VersionItem | undefined>(undefined)
  const [pushRecord, setPushRecord] = useState<Version.VersionItem | undefined>(undefined)

  const handleDeleteWithNotice = (record: Version.VersionItem) => {
    Modal.confirm({
      title: t.deleteTitle,
      content: t.deleteDesc,
      okText: t.confirm,
      cancelText: t.cancel,
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await deleteVersion({ id: String(record.id ?? '') })
        if (res?.success) {
          message.info(t.deleteSuccess)
          instanceRef.current?.action?.reload()
        }
      }
    })
  }

  return (
    <PageContainer pageBgColorMode="gray">
      <div className="mb-4">
        <Collapse
          defaultActiveKey={['analytics']}
          items={[
            {
              key: 'analytics',
              label: (
                <Space>
                  <BarChartOutlined className="text-blue-600" />
                  <span className="font-medium">{t.analyticsHeader}</span>
                </Space>
              ),
              children: <AnalyticsPanel versions={versions} />
            }
          ]}
        />
      </div>

      <StandardTable
        columns={getColumns()}
        hideSearch
        showOptionColumn
        hiddenDeleteBtn
        opColumnWidth={210}
        renderEditBtn={(record) => (
          <Space size={10}>
            <a className="!text-blue-600 text-sm font-medium" onClick={() => setDetailRecord(record)}>
              {t.detailBtn}
            </a>
            {record.pushStatus !== 'deleted' && (
              <a className="!text-green-600 text-sm font-medium" onClick={() => setPushRecord(record)}>
                <SendOutlined className="mr-1" />
                {t.pushBtn}
              </a>
            )}
            <a
              className="!text-primary text-sm font-medium"
              onClick={() => {
                setModalInfo(record)
                modalRef.current?.show()
              }}
            >
              <FormattedMessage id="common.bianji" />
            </a>
            {record.pushStatus !== 'deleted' && (
              <a className="!text-red-500 text-sm font-medium" onClick={() => handleDeleteWithNotice(record)}>
                {t.deleteBtn}
              </a>
            )}
          </Space>
        )}
        tableExtraRender={() => (
          <AddButton
            onClick={() => {
              setModalInfo(undefined)
              modalRef.current?.show()
            }}
          >
            <FormattedMessage id="mt.xinzengbanben" />
          </AddButton>
        )}
        action={{
          query: async (params) => {
            const res = await getVersionList(params)
            if (res?.success && Array.isArray(res.data?.records)) {
              setVersions(res.data.records)
            }
            return res
          },
          del: (params) => deleteVersion({ id: String(params.id) })
        }}
        getInstance={(instance) => (instanceRef.current = instance)}
      />

      <ModalForm
        info={modalInfo}
        ref={modalRef}
        reload={() => instanceRef.current?.action?.reload()}
        onClose={() => setModalInfo(undefined)}
      />

      <DetailModal
        open={Boolean(detailRecord)}
        record={detailRecord}
        versions={versions}
        onClose={() => setDetailRecord(undefined)}
        onOpenPush={(rec) => {
          setDetailRecord(undefined)
          setPushRecord(rec)
        }}
      />

      <PushModal
        open={Boolean(pushRecord)}
        record={pushRecord}
        onClose={() => setPushRecord(undefined)}
        reload={() => instanceRef.current?.action?.reload()}
      />
    </PageContainer>
  )
}
