import { message, Modal } from 'antd'
import { useCallback, useMemo, useRef, useState } from 'react'

import type { Instance } from '@/components/Admin/StandardTable'
import StandardTable from '@/components/Admin/StandardTable'
import TableAction from '@/components/Admin/TableAction'
import { AddButton } from '@/components/Base/Button'
import type { SmsConfigItem, SmsListParams, SmsTemplateItem } from '@/services/api/sms'
import { enableSms, getSmsList, removeSms } from '@/services/api/sms'

import { isSmsEnabled, toSmsTemplateItem } from '../../smsHelpers'
import SendTestModal from '../Gateway/SendTestModal'
import TemplateModalForm from './ModalForm'
import { getTemplateColumns } from './tableConfig'

export default function SmsTemplateTab() {
  const tableRef = useRef<Instance>()
  const [templates, setTemplates] = useState<SmsTemplateItem[]>([])
  const [gateways, setGateways] = useState<SmsConfigItem[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<SmsTemplateItem | null>(null)
  const [testModalOpen, setTestModalOpen] = useState(false)
  const [testCode, setTestCode] = useState<string | undefined>(undefined)

  const columns = useMemo(() => getTemplateColumns(), [])

  const reloadTable = useCallback(() => {
    tableRef.current?.action?.reload()
  }, [])

  const handleEnable = (record: SmsTemplateItem) => {
    Modal.confirm({
      title: '启用短信模板',
      content: `确认启用模板「${record.templateName}」吗？`,
      okText: '确认启用',
      cancelText: '取消',
      onOk: async () => {
        const res = await enableSms(String(record.id))
        if (res?.success) {
          message.success('短信模板已启用')
          reloadTable()
        } else {
          message.error(res?.message || res?.msg || '启用短信模板失败')
        }
      }
    })
  }

  const handleDelete = (record: SmsTemplateItem) => {
    Modal.confirm({
      title: '删除短信模板',
      content: `确认删除模板「${record.templateName}」吗？`,
      okText: '确认删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        const res = await removeSms(String(record.id))
        if (res?.success) {
          message.success('短信模板删除成功')
          reloadTable()
        } else {
          message.error(res?.message || res?.msg || '删除短信模板失败')
        }
      }
    })
  }

  return (
    <>
      <StandardTable<SmsTemplateItem, SmsListParams>
        columns={columns}
        search={{ span: 5 }}
        showOptionColumn
        opColumnWidth={230}
        tableExtraRender={() => (
          <AddButton
            onClick={() => {
              setEditingRecord(null)
              setModalOpen(true)
            }}
          >
            新增模板
          </AddButton>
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
                setTestCode(record.smsCode)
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
            const rawRecords = (res?.data?.records || []).map((item) => ({
              ...item,
              id: String(item.id)
            }))
            const mappedTemplates = rawRecords.map(toSmsTemplateItem)
            setGateways(rawRecords)
            setTemplates(mappedTemplates)
            return {
              ...res,
              data: {
                ...(res?.data || { total: 0, size: 20, pages: 0, current: 1 }),
                records: mappedTemplates
              }
            }
          }
        }}
        getInstance={(instance) => {
          tableRef.current = instance
        }}
      />

      <TemplateModalForm
        open={modalOpen}
        editingRecord={editingRecord}
        existingTemplates={templates}
        gateways={gateways}
        onCancel={() => setModalOpen(false)}
        onSuccess={() => {
          setModalOpen(false)
          setEditingRecord(null)
          reloadTable()
        }}
      />

      <SendTestModal open={testModalOpen} gateways={gateways} defaultCode={testCode} onCancel={() => setTestModalOpen(false)} />
    </>
  )
}
