import { ReloadOutlined } from '@ant-design/icons'
import { useRequest } from 'ahooks'
import { Alert, Button, Input, Modal, Select, Space, Table, Typography } from 'antd'
import React, { useEffect, useMemo, useState } from 'react'

import { getSymbolPageList } from '@/services/api/tradeCore/symbol'
import type { GatewayRecord, GatewaySymbolBrowseItem, GatewaySymbolImportTask } from '@/services/api/tradeEngine'
import { browseGatewaySymbols, extractTradeEngineError, startGatewaySymbolSync } from '@/services/api/tradeEngine'

type SymbolRow = Pick<GatewaySymbolBrowseItem, 'sourceSymbol' | 'mappedSymbol'>

interface BrowseSymbolsModalProps {
  gateway: GatewayRecord
  onImported: () => void
  onClose: () => void
}

export default function BrowseSymbolsModal({ gateway, onImported, onClose }: BrowseSymbolsModalProps) {
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [items, setItems] = useState<SymbolRow[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [template, setTemplate] = useState<string>()
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<GatewaySymbolImportTask>()
  const [refresh, setRefresh] = useState(0)
  const templates = useRequest(
    async (symbol = '') => {
      const res = await getSymbolPageList({ current: 1, size: 50, status: 'ENABLE', symbol: symbol.trim() || undefined })
      if (!res.success) throw new Error(extractTradeEngineError(res, '无法加载模板品种'))
      return (res.data?.records || []).flatMap((item) => (item.symbol ? [{ value: item.symbol, label: item.symbol }] : []))
    },
    { debounceWait: 250 }
  )

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setSelected([])
    setItems([])
    setResult(undefined)
    browseGatewaySymbols(gateway.id).then((res) => {
      if (cancelled) return
      if (res.success && Array.isArray(res.data)) setItems(res.data)
      else setError(extractTradeEngineError(res, '无法获取上游品种清单'))
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [gateway.id, refresh])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return items.filter((item) => item.sourceSymbol.toLowerCase().includes(keyword) || item.mappedSymbol.toLowerCase().includes(keyword))
  }, [items, search])

  const submit = async () => {
    if (!template || !selected.length || selected.length > 200 || importing) return
    setImporting(true)
    setError('')
    setResult(undefined)
    try {
      const res = await startGatewaySymbolSync({
        gatewayId: gateway.id,
        templateSymbol: template,
        symbols: selected,
        onlyImportNew: true,
        conflictStrategy: 'SKIP',
        syncHistoryTicks: false,
        syncHistoryKline: false,
        syncSymbolInfo: false
      })
      if (!res.success || res.data?.status !== 'COMPLETED' || res.data.gatewayId !== gateway.id || !res.data.taskId) {
        setError(extractTradeEngineError(res, '未确认导入成功，请查看网关日志'))
        return
      }
      setResult(res.data)
      setSelected([])
      onImported()
    } finally {
      setImporting(false)
    }
  }

  return (
    <Modal
      open
      title={`浏览上游品种 · ${gateway.name}`}
      width={840}
      maskClosable={false}
      closable={!importing}
      keyboard={!importing}
      onCancel={onClose}
      cancelText="关闭"
      cancelButtonProps={{ disabled: importing }}
      okText={`导入所选品种（${selected.length}）`}
      okButtonProps={{ disabled: loading || !template || !selected.length || selected.length > 200 }}
      confirmLoading={importing}
      onOk={submit}
    >
      <Space direction="vertical" style={{ width: '100%' }} size="middle">
        <Alert
          type="info"
          showIcon
          message="每次最多导入 200 个品种。新品种复制模板的分组和合约配置，默认禁用。启用前请核对精度、币种及交易条件。已有品种将跳过。"
        />
        {templates.error && <Alert type="error" showIcon message={templates.error.message} />}
        {error && <Alert type="error" showIcon message={error} />}
        {result && <Alert type="success" showIcon message={result.message} description={`导入任务 ${result.taskId}`} />}
        <Space wrap>
          <Select
            showSearch
            filterOption={false}
            onSearch={templates.run}
            loading={templates.loading}
            notFoundContent={templates.loading ? '加载中…' : '没有匹配的已启用品种'}
            placeholder="选择已启用的模板品种"
            style={{ width: 260 }}
            value={template}
            options={templates.data}
            disabled={importing}
            onChange={setTemplate}
          />
          <Input.Search
            placeholder="搜索源品种或平台品种"
            allowClear
            style={{ width: 240 }}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Button icon={<ReloadOutlined />} loading={loading} disabled={importing} onClick={() => setRefresh((v) => v + 1)}>
            刷新清单
          </Button>
        </Space>
        {selected.length > 200 && <Typography.Text type="danger">请选择不超过 200 个品种</Typography.Text>}
        <Table<SymbolRow>
          rowKey="sourceSymbol"
          size="small"
          loading={loading}
          dataSource={filtered}
          rowSelection={{
            preserveSelectedRowKeys: true,
            selectedRowKeys: selected,
            onChange: (keys) => setSelected(keys.map(String)),
            getCheckboxProps: () => ({ disabled: importing })
          }}
          columns={[
            { title: 'LP 源品种', dataIndex: 'sourceSymbol' },
            { title: '映射平台品种', dataIndex: 'mappedSymbol' }
          ]}
          pagination={{ pageSize: 8, showTotal: (total) => `共 ${total} 个上游品种` }}
        />
      </Space>
    </Modal>
  )
}
