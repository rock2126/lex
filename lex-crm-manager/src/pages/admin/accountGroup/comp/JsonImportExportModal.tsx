import { DownloadOutlined, UploadOutlined } from '@ant-design/icons'
import { Alert, Button, Input, message, Modal, Space, Tabs, Upload } from 'antd'
import { useMemo, useState } from 'react'

import {
  AccountGroupExportRecord,
  AccountGroupRootType,
  parseAccountGroupsJson,
  serializeAccountGroupsJson
} from '@/pages/admin/accountGroup/rules'
import { importAccountGroupsJson } from '@/services/api/tradeCore/accountGroup'

type JsonImportExportModalProps = {
  open: boolean
  rows: readonly AccountGroup.AccountGroupPageListItem[]
  defaultRootType: AccountGroupRootType
  onClose: () => void
  onSuccess: () => void
}

export default function JsonImportExportModal({ open, rows, defaultRootType, onClose, onSuccess }: JsonImportExportModalProps) {
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export')
  const [importText, setImportText] = useState('')
  const [importing, setImporting] = useState(false)

  const exportRecords = useMemo<AccountGroupExportRecord[]>(
    () =>
      rows.map((item) => ({
        id: item.id !== undefined ? String(item.id) : undefined,
        groupCode: item.groupCode || '',
        groupName: item.groupName || '',
        rootType: item.rootType || (item.isSimulate ? 'Demo' : defaultRootType),
        currencyUnit: item.currencyUnit || 'USD',
        currencyDecimal: item.currencyDecimal ?? 2,
        orderMode: item.orderMode || 'LOCKED_POSITION',
        addAdvanceCharge: item.addAdvanceCharge !== undefined ? String(item.addAdvanceCharge) : '50',
        compelCloseRatio: item.compelCloseRatio !== undefined ? String(item.compelCloseRatio) : '30',
        enableQphbcfjy: item.enableQphbcfjy ?? true,
        deductCreditOnNegBalance: item.deductCreditOnNegBalance ?? false,
        feeMode: item.feeMode || 'SWAP',
        expiryDays: item.expiryDays ?? 0,
        expiryBasis: item.expiryBasis || 'LAST_ACCESS',
        remark: item.remark || ''
      })),
    [rows, defaultRootType]
  )

  const exportJsonText = useMemo(() => serializeAccountGroupsJson(exportRecords), [exportRecords])

  const parsedPreview = useMemo(() => {
    if (!importText.trim()) return null
    return parseAccountGroupsJson(importText)
  }, [importText])

  const handleDownloadJson = () => {
    const blob = new Blob([exportJsonText], { type: 'application/json;charset=utf-8' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `account_groups_${defaultRootType.toLowerCase()}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
    message.success(`已导出 ${exportRecords.length} 个账户组 JSON`)
  }

  const handleImportSubmit = async () => {
    const parsed = parseAccountGroupsJson(importText)
    if (!parsed.valid) {
      message.error(parsed.error || 'JSON 校验失败')
      return
    }
    setImporting(true)
    try {
      const payload: AccountGroup.SubmitAccountGroupParams[] = parsed.records.map((rec) => ({
        groupCode: rec.groupCode,
        groupName: rec.groupName,
        rootType: rec.rootType,
        isSimulate: rec.rootType === 'Demo',
        currencyUnit: rec.currencyUnit,
        currencyDecimal: rec.currencyDecimal,
        orderMode: rec.orderMode as API.OrderMode,
        addAdvanceCharge: rec.addAdvanceCharge,
        compelCloseRatio: rec.compelCloseRatio,
        enableQphbcfjy: rec.enableQphbcfjy,
        deductCreditOnNegBalance: rec.deductCreditOnNegBalance,
        feeMode: rec.feeMode,
        expiryDays: rec.expiryDays,
        expiryBasis: rec.expiryBasis,
        remark: rec.remark
      }))
      const res = await importAccountGroupsJson(payload)
      if (res.success) {
        const failedCount = res.data?.failedCount ?? 0
        if (failedCount > 0) {
          message.warning(`导入完成：成功 ${res.data?.successCount ?? 0} 个，失败 ${failedCount} 个`)
        } else {
          message.success(`成功导入 ${payload.length} 个账户组`)
        }
        onSuccess()
        onClose()
      } else {
        message.error(res.msg || '导入失败')
      }
    } finally {
      setImporting(false)
    }
  }

  return (
    <Modal
      open={open}
      title="账户组 JSON 导入 / 导出"
      width={680}
      onCancel={onClose}
      footer={
        activeTab === 'export'
          ? [
              <Button key="close" onClick={onClose}>
                关闭
              </Button>,
              <Button key="download" type="primary" icon={<DownloadOutlined />} onClick={handleDownloadJson}>
                下载 JSON ({exportRecords.length} 条)
              </Button>
            ]
          : [
              <Button key="close" onClick={onClose}>
                取消
              </Button>,
              <Button key="import" type="primary" loading={importing} disabled={!parsedPreview?.valid} onClick={handleImportSubmit}>
                确认导入
              </Button>
            ]
      }
    >
      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as 'export' | 'import')}
        items={[
          {
            key: 'export',
            label: `导出 JSON (${exportRecords.length})`,
            children: (
              <div className="space-y-3">
                <div className="text-xs text-gray-500">
                  保留字符串精度（ID 与保证金比例均为字符串序列化），支持 6 种分币与 134 种标准货币。
                </div>
                <Input.TextArea rows={12} readOnly value={exportJsonText} className="font-mono text-xs" />
              </div>
            )
          },
          {
            key: 'import',
            label: '导入 JSON',
            children: (
              <div className="space-y-3">
                <Space>
                  <Upload
                    accept=".json,application/json"
                    showUploadList={false}
                    beforeUpload={(file) => {
                      const reader = new FileReader()
                      reader.onload = () => {
                        setImportText(typeof reader.result === 'string' ? reader.result : '')
                      }
                      reader.readAsText(file)
                      return false
                    }}
                  >
                    <Button icon={<UploadOutlined />}>选择 JSON 文件</Button>
                  </Upload>
                  <span className="text-xs text-gray-500">或在下方直接粘贴账户组 JSON 数组</span>
                </Space>

                <Input.TextArea
                  rows={10}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='[{"groupCode":"Real/VIP_USC","rootType":"Real","currencyUnit":"USC","currencyDecimal":2,"addAdvanceCharge":"50","compelCloseRatio":"30"}]'
                  className="font-mono text-xs"
                />

                {parsedPreview && (
                  <Alert
                    type={parsedPreview.valid ? 'success' : 'error'}
                    showIcon
                    message={parsedPreview.valid ? `校验通过：共解析 ${parsedPreview.records.length} 个账户组` : parsedPreview.error}
                  />
                )}
              </div>
            )
          }
        ]}
      />
    </Modal>
  )
}
