import { Alert, Button, Form, Input, message, Modal, Select, Space, Tag } from 'antd'
import { useMemo, useState } from 'react'

import {
  AccountGroupRootType,
  ALL_CURRENCIES,
  evaluateTransferGroupConflicts,
  TransferAccountSummary,
  TransferTargetGroup
} from '@/pages/admin/accountGroup/rules'

type TransferConflictModalProps = {
  open: boolean
  targetGroup?: AccountGroup.AccountGroupPageListItem
  onClose: () => void
}

export default function TransferConflictModal({ open, targetGroup, onClose }: TransferConflictModalProps) {
  const [sourceCurrency, setSourceCurrency] = useState<string>('USD')
  const [sourceRootType, setSourceRootType] = useState<AccountGroupRootType>('Real')
  const [sourceOrderMode, setSourceOrderMode] = useState<string>('LOCKED_POSITION')
  const [openPositionsInput, setOpenPositionsInput] = useState<string>('Forex/EURUSD, Metals/XAUUSD')
  const [targetPatternsInput, setTargetPatternsInput] = useState<string>('Forex/*')

  const targetSummary: TransferTargetGroup = useMemo(
    () => ({
      groupId: String(targetGroup?.id ?? 'target'),
      groupCode: targetGroup?.groupCode || 'Real/Standard',
      currencyUnit: targetGroup?.currencyUnit || 'USD',
      rootType: targetGroup?.rootType || (targetGroup?.isSimulate ? 'Demo' : 'Real'),
      orderMode: targetGroup?.orderMode || 'LOCKED_POSITION',
      supportedSymbolPatterns: targetPatternsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }),
    [targetGroup, targetPatternsInput]
  )

  const sampleAccounts: TransferAccountSummary[] = useMemo(
    () => [
      {
        accountId: 'ACC-PREVIEW-1',
        currencyUnit: sourceCurrency,
        rootType: sourceRootType,
        orderMode: sourceOrderMode,
        openPositionSymbols: openPositionsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      }
    ],
    [sourceCurrency, sourceRootType, sourceOrderMode, openPositionsInput]
  )

  const conflictSummary = useMemo(() => evaluateTransferGroupConflicts(sampleAccounts, targetSummary), [sampleAccounts, targetSummary])

  return (
    <Modal
      open={open}
      title={`转组冲突预检汇总（目标组：${targetSummary.groupCode} / ${targetSummary.currencyUnit} / ${targetSummary.rootType}）`}
      width={680}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          关闭
        </Button>,
        <Button
          key="confirm"
          type="primary"
          disabled={!conflictSummary.allowed}
          onClick={() => {
            message.success('转组冲突预检通过（所有风险项已确认）')
            onClose()
          }}
        >
          {conflictSummary.allowed ? '确认全部风险并继续转组' : '存在硬拦截，无法转组'}
        </Button>
      ]}
    >
      <div className="space-y-4">
        <div className="text-xs text-gray-500">
          依据 20250925 转组规则：币种不同或批量混合账号类型直接硬拦截；类型不同、模式不同、持仓品种缺失将合并展示于统一确认汇总。
        </div>

        <Form layout="vertical">
          <div className="grid grid-cols-3 gap-3">
            <Form.Item label="待转入账户币种" className="mb-2">
              <Select
                showSearch
                value={sourceCurrency}
                onChange={setSourceCurrency}
                options={ALL_CURRENCIES.map((c) => ({ label: c.label, value: c.code }))}
              />
            </Form.Item>
            <Form.Item label="待转入账号类型" className="mb-2">
              <Select
                value={sourceRootType}
                onChange={setSourceRootType}
                options={[
                  { label: 'Demo', value: 'Demo' },
                  { label: 'Real', value: 'Real' },
                  { label: 'Contest', value: 'Contest' },
                  { label: 'Prop', value: 'Prop' }
                ]}
              />
            </Form.Item>
            <Form.Item label="待转入账户模式" className="mb-2">
              <Select
                value={sourceOrderMode}
                onChange={setSourceOrderMode}
                options={[
                  { label: '锁仓 (LOCKED_POSITION)', value: 'LOCKED_POSITION' },
                  { label: '净额 (NETTING)', value: 'NETTING' }
                ]}
              />
            </Form.Item>
          </div>

          <Form.Item label="当前持仓品种（英文逗号分隔）" className="mb-2">
            <Input value={openPositionsInput} onChange={(e) => setOpenPositionsInput(e.target.value)} />
          </Form.Item>
          <Form.Item label="目标组支持品种通配符（英文逗号分隔）" className="mb-2">
            <Input value={targetPatternsInput} onChange={(e) => setTargetPatternsInput(e.target.value)} />
          </Form.Item>
        </Form>

        {conflictSummary.hardBlocks.length > 0 && (
          <Alert
            type="error"
            showIcon
            message="硬拦截（禁止转组）"
            description={
              <ul className="list-disc pl-4 m-0">
                {conflictSummary.hardBlocks.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            }
          />
        )}

        {conflictSummary.confirmWarnings.length > 0 && (
          <Alert
            type="warning"
            showIcon
            message={`合并风险确认项（共 ${conflictSummary.confirmWarnings.length} 项）`}
            description={
              <div className="space-y-2">
                <ul className="list-disc pl-4 m-0">
                  {conflictSummary.confirmWarnings.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
                {conflictSummary.unsupportedSymbols.length > 0 && (
                  <Space wrap>
                    {conflictSummary.unsupportedSymbols.map((sym) => (
                      <Tag key={sym} color="red">
                        [Not supported] {sym}
                      </Tag>
                    ))}
                  </Space>
                )}
              </div>
            }
          />
        )}

        {conflictSummary.hardBlocks.length === 0 && conflictSummary.confirmWarnings.length === 0 && (
          <Alert type="success" showIcon message="无冲突，可直接安全转组。" />
        )}
      </div>
    </Modal>
  )
}
