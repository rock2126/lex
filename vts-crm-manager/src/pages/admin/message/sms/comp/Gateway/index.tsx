import { Button, message, Modal } from 'antd'
import { useCallback, useMemo, useRef, useState } from 'react'

import type { Instance } from '@/components/Admin/StandardTable'
import StandardTable from '@/components/Admin/StandardTable'
import TableAction from '@/components/Admin/TableAction'
import { AddButton } from '@/components/Base/Button'
import type { SmsConfigItem, SmsListParams } from '@/services/api/sms'
import { enableSms, getSmsList, removeSms } from '@/services/api/sms'

import { isSmsEnabled } from '../../smsHelpers'
import GatewayModalForm from './GatewayModalForm'
import SendTestModal from './SendTestModal'
import { getGatewayColumns } from './tableConfig'

export default function SmsGatewayTab() {
  const tableRef = useRef<Instance>()
  const [gateways, setGateways] = useState<SmsConfigItem[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<SmsConfigItem | null>(null)
  const [testModalOpen, setTestModalOpen] = useState(false)
  const [testDefaultCode, setTestDefaultCode] = useState<string | undefined>(undefined)

  const columns = useMemo(() => getGatewayColumns(), [])

  const reloadTable = useCallback(() => {
    tableRef.current?.action?.reload()
  }, [])

  const handleEnable = (record: SmsConfigItem) => {
    Modal.confirm({
      title: '启用短信网关',
      content: `确认启用网关「${record.smsCode}」作为当前租户的默认短信通道吗？启用后其他同租户通道将切换为禁用状态。`,
      okText: '确认启用',
      cancelText: '取消',
      onOk: async () => {
        const res = await enableSms(String(record.id))
        if (res?.success) {
          message.success('短信网关已启用')
          reloadTable()
        } else {
          message.error(res?.message || res?.msg || '启用短信网关失败')
        }
      }
    })
  }

  const handleDelete = (record: SmsConfigItem) => {
    Modal.confirm({
      title: '删除短信网关',
      content: `确认删除网关「${record.smsCode}」吗？删除后关联该通道的短信发送将无法使用。`,
      okText: '确认删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        const res = await removeSms(String(record.id))
        if (res?.success) {
          message.success('短信网关删除成功')
          reloadTable()
        } else {
          message.error(res?.message || res?.msg || '删除短信网关失败')
        }
      }
    })
  }

  return (
    <>
      <StandardTable<SmsConfigItem, SmsListParams>
        columns={columns}
        search={{ span: 5 }}
        showOptionColumn
        opColumnWidth={230}
        tableExtraRender={() => (
          <div className="flex items-center gap-2">
            <AddButton
              onClick={() => {
                setEditingRecord(null)
                setModalOpen(true)
              }}
            >
              新增网关
            </AddButton>
            <Button
              onClick={() => {
                setTestDefaultCode(gateways.find((item) => isSmsEnabled(item.status))?.smsCode || gateways[0]?.smsCode)
                setTestModalOpen(true)
              }}
              disabled={gateways.length === 0}
            >
              发送测试短信
            </Button>
          </div>
        )}
        renderOptionColumn={(record) => (
          <div className="inline-flex items-center gap-3">
            {!isSmsEnabled(record.status) && <TableAction onClick={() => handleEnable(record)}>启用</TableAction>}
            <TableAction
              onClick={() => {
                setEditingRecord(record)
                setModalOpen(true)
              }}
            >
              编辑
            </TableAction>
            <TableAction
              onClick={() => {
                setTestDefaultCode(record.smsCode)
                setTestModalOpen(true)
              }}
            >
              测试
            </TableAction>
            <TableAction danger onClick={() => handleDelete(record)}>
              删除
            </TableAction>
          </div>
        )}
        action={{
          query: async (params) => {
            const res = await getSmsList({
              current: params.current || 1,
              size: params.size || 20,
              ...(params.smsCode ? { smsCode: params.smsCode } : {}),
              ...(params.category !== undefined ? { category: params.category } : {}),
              ...(params.status !== undefined ? { status: params.status } : {})
            })
            const records = (res?.data?.records || []).map((item) => ({
              ...item,
              id: String(item.id)
            }))
            setGateways(records)
            return {
              ...res,
              data: {
                ...(res?.data || { total: 0, size: 20, pages: 0, current: 1 }),
                records
              }
            }
          }
        }}
        getInstance={(instance) => {
          tableRef.current = instance
        }}
      />

      <GatewayModalForm
        open={modalOpen}
        editingRecord={editingRecord}
        onCancel={() => setModalOpen(false)}
        onSuccess={() => {
          setModalOpen(false)
          setEditingRecord(null)
          reloadTable()
        }}
      />

      <SendTestModal open={testModalOpen} gateways={gateways} defaultCode={testDefaultCode} onCancel={() => setTestModalOpen(false)} />
    </>
  )
}
