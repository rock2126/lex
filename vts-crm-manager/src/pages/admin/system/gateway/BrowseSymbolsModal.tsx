import { MinusOutlined, ReloadOutlined, StopOutlined, SyncOutlined } from '@ant-design/icons'
import { Alert, Button, Checkbox, Descriptions, Input, message, Modal, Progress, Select, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { GatewayRecord, GatewaySymbolBrowseItem, GatewaySymbolImportTask, SymbolConflictStrategy } from '@/services/api/tradeEngine'
import {
  extractTradeEngineError,
  getGatewayHedgeSymbols,
  getGatewaySymbolSyncStatus,
  isPendingBackendResponse,
  startGatewaySymbolSync,
  stopGatewaySymbolSync
} from '@/services/api/tradeEngine'

import { buildBrowseSymbolItems } from './model'

const { Text } = Typography

export interface BrowseSymbolsModalProps {
  open: boolean
  minimized: boolean
  gateway: GatewayRecord | null
  activeTask: GatewaySymbolImportTask | null
  onTaskChange: (task: GatewaySymbolImportTask | null) => void
  onMinimize: () => void
  onClose: () => void
}

export const BrowseSymbolsModal: React.FC<BrowseSymbolsModalProps> = ({
  open,
  minimized,
  gateway,
  activeTask,
  onTaskChange,
  onMinimize,
  onClose
}) => {
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<GatewaySymbolBrowseItem[]>([])
  const [pendingNotice, setPendingNotice] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([])
  const [activeSpecItem, setActiveSpecItem] = useState<GatewaySymbolBrowseItem | null>(null)
  const [onlyImportNew, setOnlyImportNew] = useState(true)
  const [syncHistoryTicks, setSyncHistoryTicks] = useState(false)
  const [syncHistoryKline, setSyncHistoryKline] = useState(false)
  const [syncSymbolInfo, setSyncSymbolInfo] = useState(true)
  const [conflictStrategy, setConflictStrategy] = useState<SymbolConflictStrategy>('OVERWRITE')

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const prevSymbolsRef = useRef<Record<string, string[]>>({})

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  const loadUpstreamSymbols = useCallback(async () => {
    if (!gateway) return
    setLoading(true)
    setPendingNotice('')
    try {
      const res = await getGatewayHedgeSymbols(gateway.code)
      if (!res?.success) {
        const pending = isPendingBackendResponse(res)
        setPendingNotice(
          pending.pendingBackend
            ? pending.message
            : extractTradeEngineError(res, '未能从上游 LP 获取品种清单（可能未连接或未返回 SecurityList 35=y）')
        )
        setItems([])
        return
      }
      const rawList = Array.isArray(res.data) ? res.data : []
      const prev = prevSymbolsRef.current[gateway.code] || []
      const built = buildBrowseSymbolItems(rawList, gateway.symbolMappings || [], prev)
      prevSymbolsRef.current[gateway.code] = rawList
      setItems(built)
      if (built.length > 0 && !activeSpecItem) {
        setActiveSpecItem(built[0])
      }
    } finally {
      setLoading(false)
    }
  }, [gateway, activeSpecItem])

  useEffect(() => {
    if (open && !minimized && gateway) {
      loadUpstreamSymbols()
    }
  }, [open, minimized, gateway, loadUpstreamSymbols])

  // Poll backend task status while running
  useEffect(() => {
    clearPoll()
    if (!activeTask || !gateway) return
    if (activeTask.status !== 'RUNNING' && activeTask.status !== 'PENDING') return

    pollTimerRef.current = setInterval(async () => {
      const res = await getGatewaySymbolSyncStatus(gateway.id, activeTask.taskId)
      if (res?.success && res.data) {
        onTaskChange(res.data)
        if (res.data.status === 'COMPLETED' || res.data.status === 'STOPPED' || res.data.status === 'FAILED') {
          clearPoll()
        }
      } else {
        clearPoll()
      }
    }, 2000)

    return clearPoll
  }, [activeTask, gateway, clearPoll, onTaskChange])

  const filteredItems = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase()
    if (!kw) return items
    return items.filter(
      (item) =>
        item.sourceSymbol.toLowerCase().includes(kw) ||
        item.mappedSymbol.toLowerCase().includes(kw) ||
        item.category.toLowerCase().includes(kw)
    )
  }, [items, searchKeyword])

  const isRunning = activeTask?.status === 'RUNNING' || activeTask?.status === 'PENDING'

  const handleStartSync = async () => {
    if (!gateway) return
    const targetSymbols =
      selectedRowKeys.length > 0 ? selectedRowKeys : items.filter((i) => i.diffStatus !== 'REMOVED').map((i) => i.sourceSymbol)
    const res = await startGatewaySymbolSync({
      gatewayId: gateway.id,
      symbols: targetSymbols,
      onlyImportNew,
      syncHistoryTicks,
      syncHistoryKline,
      syncSymbolInfo,
      conflictStrategy
    })
    if (!res?.success || !res.data) {
      message.error(extractTradeEngineError(res, '启动网关品种导入/同步任务失败'))
      return
    }
    onTaskChange(res.data)
    message.info(`已启动导入任务（共 ${res.data.totalCount || targetSymbols.length} 个品种）`)
  }

  const handleRequestStop = () => {
    if (!gateway || !activeTask) return
    Modal.confirm({
      title: '确认停止导入？',
      content: '停止后将终止当前任务，已同步的数据会保留，是否确认停止？',
      okText: '确认停止',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await stopGatewaySymbolSync(gateway.id, activeTask.taskId)
        if (!res?.success) {
          message.error(extractTradeEngineError(res, '停止同步任务失败'))
          return
        }
        clearPoll()
        onTaskChange({ ...activeTask, status: 'STOPPED' })
        message.info('已停止同步任务，已同步数据已保留')
      }
    })
  }

  const handleModalCancel = () => {
    if (isRunning) {
      handleRequestStop()
      return
    }
    onClose()
  }

  const columns: ColumnsType<GatewaySymbolBrowseItem> = [
    {
      title: 'LP 源品种',
      dataIndex: 'sourceSymbol',
      width: 150,
      render: (val: string, row) => (
        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setActiveSpecItem(row)}>
          {val}
        </Button>
      )
    },
    {
      title: '映射平台品种',
      dataIndex: 'mappedSymbol',
      width: 150
    },
    {
      title: '分类',
      dataIndex: 'category',
      width: 100
    },
    {
      title: '变更标识',
      dataIndex: 'diffStatus',
      width: 100,
      render: (status: GatewaySymbolBrowseItem['diffStatus']) => {
        if (status === 'NEW') return <Tag color="green">新增</Tag>
        if (status === 'REMOVED') return <Tag color="red">已移除</Tag>
        if (status === 'MODIFIED') return <Tag color="orange">有变更</Tag>
        return <Tag>存量</Tag>
      }
    },
    {
      title: '精度/合约大小',
      width: 130,
      render: (_, row) => `${row.digits} 位 / ${row.contractSize}`
    }
  ]

  return (
    <Modal
      open={open && !minimized}
      title={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingRight: 32 }}>
          <span>浏览网关品种 - {gateway?.name || ''}</span>
          {isRunning && (
            <Button size="small" icon={<MinusOutlined />} onClick={onMinimize}>
              最小化后台运行
            </Button>
          )}
        </div>
      }
      width={920}
      maskClosable={false}
      onCancel={handleModalCancel}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {selectedRowKeys.length > 0
              ? `已勾选 ${selectedRowKeys.length} 个品种（仅同步所选品种）`
              : '未勾选具体品种时，将同步全量上游品种（不存在则自动导入至 _init_/网关名）'}
          </Text>
          <Space>
            {isRunning ? (
              <>
                <Button icon={<MinusOutlined />} onClick={onMinimize}>
                  最小化
                </Button>
                <Button danger icon={<StopOutlined />} onClick={handleRequestStop}>
                  停止导入
                </Button>
              </>
            ) : (
              <>
                <Button onClick={onClose}>关闭</Button>
                <Button type="primary" icon={<SyncOutlined />} onClick={handleStartSync} disabled={items.length === 0}>
                  开始导入 / 立即同步
                </Button>
              </>
            )}
          </Space>
        </div>
      }
    >
      {pendingNotice && <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={pendingNotice} />}

      {activeTask && (
        <Alert
          type={
            activeTask.status === 'COMPLETED'
              ? 'success'
              : activeTask.status === 'FAILED'
              ? 'error'
              : activeTask.status === 'STOPPED'
              ? 'warning'
              : 'info'
          }
          style={{ marginBottom: 12 }}
          message={
            <Space direction="vertical" style={{ width: '100%' }} size={4}>
              <div>
                {activeTask.status === 'RUNNING' || activeTask.status === 'PENDING'
                  ? `正在同步（${activeTask.progressPercent}%）…… 新增 ${activeTask.importedNewCount}，更新 ${activeTask.updatedCount}，失败 ${activeTask.failedCount}`
                  : activeTask.status === 'COMPLETED'
                  ? `同步完成：成功导入 ${activeTask.importedNewCount} 个新品种，更新了 ${activeTask.updatedCount} 个品种（失败 ${activeTask.failedCount}）`
                  : activeTask.status === 'STOPPED'
                  ? `任务已停止：已同步数据已保留（新增 ${activeTask.importedNewCount}，更新 ${activeTask.updatedCount}）`
                  : `同步失败：${activeTask.message || '请检查网关日志'}`}
              </div>
              <Progress
                percent={activeTask.progressPercent}
                size="small"
                status={activeTask.status === 'FAILED' ? 'exception' : activeTask.status === 'COMPLETED' ? 'success' : 'active'}
              />
            </Space>
          }
        />
      )}

      <Space wrap style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }}>
        <Space wrap>
          <Input.Search
            placeholder="搜索 LP 源品种 / 映射品种 / 分类"
            allowClear
            style={{ width: 260 }}
            value={searchKeyword}
            onChange={(e) => setSearchKeyword(e.target.value)}
          />
          <Button icon={<ReloadOutlined />} loading={loading} onClick={loadUpstreamSymbols}>
            拉取 LP 清单
          </Button>
        </Space>
        <Space wrap>
          <Checkbox checked={onlyImportNew} onChange={(e) => setOnlyImportNew(e.target.checked)}>
            仅导入新品种至 _init_/{gateway?.name || 'gateway'}
          </Checkbox>
          <Checkbox checked={syncSymbolInfo} onChange={(e) => setSyncSymbolInfo(e.target.checked)}>
            同步规格/利息/时段
          </Checkbox>
          <Checkbox checked={syncHistoryKline} onChange={(e) => setSyncHistoryKline(e.target.checked)}>
            同步 K 线
          </Checkbox>
          <Checkbox checked={syncHistoryTicks} onChange={(e) => setSyncHistoryTicks(e.target.checked)}>
            同步 Tick
          </Checkbox>
          <Select
            size="small"
            style={{ width: 130 }}
            value={conflictStrategy}
            onChange={setConflictStrategy}
            options={[
              { label: '冲突覆盖', value: 'OVERWRITE' },
              { label: '冲突跳过', value: 'SKIP' },
              { label: '合并缺失', value: 'MERGE' }
            ]}
          />
        </Space>
      </Space>

      <Table
        rowKey="sourceSymbol"
        size="small"
        loading={loading}
        dataSource={filteredItems}
        columns={columns}
        pagination={{ pageSize: 8, showTotal: (t) => `共匹配到 ${t} 个上游品种` }}
        rowSelection={{
          selectedRowKeys,
          onChange: (keys) => setSelectedRowKeys(keys.map(String)),
          getCheckboxProps: (row) => ({ disabled: row.diffStatus === 'REMOVED' || isRunning })
        }}
      />

      {activeSpecItem && (
        <Descriptions
          size="small"
          bordered
          column={3}
          style={{ marginTop: 12 }}
          title={`品种规格预览：${activeSpecItem.sourceSymbol} → ${activeSpecItem.mappedSymbol}`}
        >
          <Descriptions.Item label="分类">{activeSpecItem.category}</Descriptions.Item>
          <Descriptions.Item label="报价小数位">{activeSpecItem.digits}</Descriptions.Item>
          <Descriptions.Item label="合约大小">{activeSpecItem.contractSize}</Descriptions.Item>
          <Descriptions.Item label="保证金货币">{activeSpecItem.marginCurrency}</Descriptions.Item>
          <Descriptions.Item label="盈利货币">{activeSpecItem.profitCurrency}</Descriptions.Item>
          <Descriptions.Item label="手数范围">
            {activeSpecItem.minLot} ~ {activeSpecItem.maxLot}（步长 {activeSpecItem.lotStep}）
          </Descriptions.Item>
          <Descriptions.Item label="交易时段" span={3}>
            {activeSpecItem.tradingHoursSummary}
          </Descriptions.Item>
        </Descriptions>
      )}
    </Modal>
  )
}

export default BrowseSymbolsModal
