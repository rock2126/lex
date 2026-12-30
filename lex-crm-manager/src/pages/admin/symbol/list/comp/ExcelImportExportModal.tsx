import { DownloadOutlined, InboxOutlined } from '@ant-design/icons'
import { Alert, Button, message, Modal, Radio, Space, Upload } from 'antd'
import type { UploadFile } from 'antd/es/upload/interface'
import { useState } from 'react'

import { addSymbol, batchUpdateSymbols, getSymbolPageList } from '@/services/api/tradeCore/symbol'

type ExcelImportExportModalProps = {
  open: boolean
  mode: 'SYMBOL' | 'SWAP'
  onClose: () => void
  onSuccess: () => void
}

function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

function escapeCsvCell(value: unknown): string {
  const str = value === undefined || value === null ? '' : String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function parseCsvLines(text: string): Record<string, string>[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return []
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''))
  const rows: Record<string, string>[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
    const record: Record<string, string> = {}
    headers.forEach((h, idx) => {
      record[h] = cols[idx] ?? ''
    })
    rows.push(record)
  }
  return rows
}

export default function ExcelImportExportModal({ open, mode, onClose, onSuccess }: ExcelImportExportModalProps) {
  const [importType, setImportType] = useState<'UPDATE' | 'ADD'>('UPDATE')
  const [fileList, setFileList] = useState<UploadFile[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<(Symbol.ExcelImportResult & { failedCsv?: string }) | null>(null)

  const handleDownloadTemplate = () => {
    const header =
      mode === 'SWAP'
        ? 'symbol,codeSuffix,swapType,buySwap,sellSwap,daysInYear\nEURUSD,,pointMode,-0.2,-0.3,360\n'
        : importType === 'UPDATE'
        ? 'symbol,codeSuffix,symbolDecimal,contractSize,limitStopLevel,freezeLevel,minTrade,maxTrade,tradeStep\nEURUSD,,5,100000,10,20,0.01,100,0.01\n'
        : 'symbol,codeSuffix,symbolGroupId,alias,calculationType,symbolDecimal,contractSize,baseCurrency,profitCurrency\nEURUSD,,1,Euro VS US Dollar,FOREIGN_CURRENCY,5,100000,EUR,USD\n'
    const blob = new Blob([`\uFEFF${header}`], { type: 'text/csv;charset=utf-8;' })
    const fileName =
      mode === 'SWAP' ? 'swap_import_template.csv' : importType === 'UPDATE' ? 'symbol_update_template.csv' : 'symbol_add_template.csv'
    downloadBlob(blob, fileName)
    message.success('模板已下载')
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const res = await getSymbolPageList({ current: 1, size: 1000 })
      const records = res?.data?.records || []
      if (!records.length) {
        message.warning('当前没有可导出的品种数据')
        return
      }
      const csvRows: string[] = []
      if (mode === 'SWAP') {
        csvRows.push('symbol,codeSuffix,swapType,buySwap,sellSwap,daysInYear')
        for (const r of records) {
          const hc = r.symbolConf?.holdingCostConf
          csvRows.push(
            [r.symbol || '', r.codeSuffix || '', hc?.type || 'pointMode', hc?.buyBag ?? 0, hc?.sellBag ?? 0, hc?.days ?? 360]
              .map(escapeCsvCell)
              .join(',')
          )
        }
      } else {
        csvRows.push('id,symbol,codeSuffix,alias,symbolGroupId,symbolDecimal,status,calculationType,contractSize,remark')
        for (const r of records) {
          csvRows.push(
            [
              r.id ?? '',
              r.symbol || '',
              r.codeSuffix || '',
              r.alias || '',
              r.symbolGroupId ?? '',
              r.symbolDecimal ?? '',
              r.status || '',
              r.symbolConf?.calculationType || '',
              r.symbolConf?.contractSize ?? '',
              r.remark || ''
            ]
              .map(escapeCsvCell)
              .join(',')
          )
        }
      }
      const blob = new Blob([`\uFEFF${csvRows.join('\n')}`], { type: 'text/csv;charset=utf-8;' })
      downloadBlob(blob, mode === 'SWAP' ? 'symbols_swap_export.csv' : 'symbols_export.csv')
      message.success(`已导出 ${records.length} 条记录`)
    } finally {
      setExporting(false)
    }
  }

  const handleConfirmImport = async () => {
    const file = fileList[0]?.originFileObj
    if (!file) {
      message.warning('请先选择 CSV 模板文件')
      return
    }
    if (!/\.csv$/i.test(file.name)) {
      message.error('当前版本请先按系统 CSV 模板导出/填写后上传（二进制 .xls/.xlsx 服务端批量解析待后续接入）')
      return
    }

    setSubmitting(true)
    try {
      const text = await file.text()
      const parsedRows = parseCsvLines(text)
      if (!parsedRows.length) {
        message.error('未解析到有效数据行，请检查模板表头')
        return
      }

      const listRes = await getSymbolPageList({ current: 1, size: 1000 })
      const existing = listRes?.data?.records || []
      const existingByCode = new Map<string, Symbol.SymbolListItem>()
      existing.forEach((item) => {
        const key = `${(item.symbol || '').trim()}${(item.codeSuffix || '').trim()}`.toLowerCase()
        existingByCode.set(key, item)
      })

      let successCount = 0
      const failedRows: string[] = []

      for (const row of parsedRows) {
        const fullKey = `${(row.symbol || '').trim()}${(row.codeSuffix || '').trim()}`.toLowerCase()
        if (!fullKey) {
          failedRows.push(Object.values(row).join(','))
          continue
        }
        const matched = existingByCode.get(fullKey)

        if (mode === 'SWAP' || importType === 'UPDATE') {
          if (!matched?.id) {
            failedRows.push(`${row.symbol || ''},未找到对应品种`)
            continue
          }
          const patch: Partial<Symbol.SubmitSymbolParams> =
            mode === 'SWAP'
              ? {
                  holdingCostConf: {
                    ...(matched.symbolConf?.holdingCostConf || {
                      isEnable: true,
                      isHoliday: false,
                      type: 'pointMode',
                      buyBag: 0,
                      sellBag: 0,
                      days: 360,
                      multiplier: {
                        MONDAY: '1',
                        TUESDAY: '1',
                        WEDNESDAY: '3',
                        THURSDAY: '1',
                        FRIDAY: '1',
                        SATURDAY: '0',
                        SUNDAY: '0'
                      }
                    }),
                    type: (row.swapType as Symbol.HoldingCostConf['type']) || 'pointMode',
                    buyBag: Number(row.buySwap || 0),
                    sellBag: Number(row.sellSwap || 0),
                    days: Number(row.daysInYear || 360)
                  }
                }
              : {
                  ...(row.symbolDecimal ? { symbolDecimal: Number(row.symbolDecimal) } : {}),
                  ...(row.contractSize ? { contractSize: Number(row.contractSize) } : {}),
                  ...(row.limitStopLevel ? { limitStopLevel: Number(row.limitStopLevel) } : {}),
                  ...(row.freezeLevel ? { freezeLevel: Number(row.freezeLevel) } : {}),
                  ...(row.minTrade ? { minTrade: Number(row.minTrade) } : {}),
                  ...(row.maxTrade ? { maxTrade: Number(row.maxTrade) } : {}),
                  ...(row.tradeStep ? { tradeStep: Number(row.tradeStep) } : {})
                }
          const res = await batchUpdateSymbols({ ids: [String(matched.id)], patch })
          if (res.success && (res.data?.failedCount ?? 0) === 0) {
            successCount += 1
          } else {
            failedRows.push(`${row.symbol || ''},更新失败`)
          }
        } else {
          const addRes = await addSymbol({
            symbol: row.symbol,
            codeSuffix: row.codeSuffix || undefined,
            alias: row.alias || row.symbol,
            symbolGroupId: String(row.symbolGroupId ?? '').trim() || '1',
            calculationType: (row.calculationType as API.CalculationType) || 'CFD',
            symbolDecimal: Number(row.symbolDecimal || 5),
            contractSize: Number(row.contractSize || 100000),
            baseCurrency: row.baseCurrency || 'USD',
            profitCurrency: row.profitCurrency || 'USD',
            status: 'ENABLE'
          })
          if (addRes?.success) {
            successCount += 1
          } else {
            failedRows.push(`${row.symbol || ''},${addRes?.msg || '新增失败'}`)
          }
        }
      }

      setResult({
        totalCount: parsedRows.length,
        successCount,
        failedCount: failedRows.length,
        failedCsv: failedRows.length > 0 ? `symbol,reason\n${failedRows.join('\n')}` : undefined
      })
      if (successCount > 0) {
        onSuccess()
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      title={mode === 'SWAP' ? '隔夜利息批量导入 / 导出 (CSV / Excel 模板)' : '交易品种批量导入 / 导出 (CSV / Excel 模板)'}
      onCancel={() => {
        setResult(null)
        setFileList([])
        onClose()
      }}
      footer={[
        <Button key="export" icon={<DownloadOutlined />} loading={exporting} onClick={handleExport}>
          {mode === 'SWAP' ? '导出隔夜利息' : '导出至文件'}
        </Button>,
        <Button key="cancel" onClick={onClose}>
          关闭
        </Button>,
        <Button key="ok" type="primary" loading={submitting} onClick={handleConfirmImport}>
          确认导入
        </Button>
      ]}
      width={560}
    >
      <div className="space-y-4">
        {mode === 'SYMBOL' && (
          <div>
            <div className="mb-2 text-sm font-medium">数据类别（全局识别码：品种代码 + 后缀）：</div>
            <Radio.Group
              value={importType}
              onChange={(e) => setImportType(e.target.value as 'UPDATE' | 'ADD')}
              options={[
                { label: '更新产品（基于现有品种更新参数）', value: 'UPDATE' },
                { label: '新增产品（批量创建新品种）', value: 'ADD' }
              ]}
            />
          </div>
        )}

        <Space>
          <span className="text-sm text-gray-600">请按照系统模板填写并导入（支持 Excel 打开编辑后另存为 CSV）：</span>
          <Button type="link" size="small" icon={<DownloadOutlined />} onClick={handleDownloadTemplate}>
            下载模板
          </Button>
        </Space>

        <Upload.Dragger
          accept=".csv"
          maxCount={1}
          fileList={fileList}
          beforeUpload={() => false}
          onChange={({ fileList: nextList }) => {
            setFileList(nextList)
            setResult(null)
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">将 CSV 文件拖到此处，或点击上传</p>
          <p className="ant-upload-hint">支持 UTF-8 CSV 模板；通过真实品种接口逐条校验并写入</p>
        </Upload.Dragger>

        {result && (
          <Alert
            type={result.failedCount > 0 ? 'warning' : 'success'}
            showIcon
            message={`导入完成，本次导入 ${result.totalCount} 条数据，成功 ${result.successCount} 条，失败 ${result.failedCount} 条`}
            description={
              result.failedCsv ? (
                <a
                  onClick={() => {
                    downloadBlob(new Blob([`\uFEFF${result.failedCsv}`], { type: 'text/csv;charset=utf-8;' }), 'failed_import_rows.csv')
                  }}
                >
                  下载失败数据
                </a>
              ) : undefined
            }
          />
        )}
      </div>
    </Modal>
  )
}
