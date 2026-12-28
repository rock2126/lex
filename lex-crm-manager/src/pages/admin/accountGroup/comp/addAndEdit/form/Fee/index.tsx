import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { Alert, Button, Form, FormInstance, Input, message, Modal, Select, Space, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react'

import { calculateTotalCommission, CommissionCalcType, CommissionPayTiming, CommissionRule } from '@/pages/admin/accountGroup/rules'

type FeeTabProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: Record<string, unknown>) => void
  initialValues?: AccountGroup.AccountGroupPageListItem
}

const CALC_TYPE_LABELS: Record<CommissionCalcType, string> = {
  FIXED_AMOUNT: '固定金额 / 手',
  FIXED_POINTS: '固定点数 / 手',
  NOTIONAL_PCT: '成交价值百分比 (%)'
}

const PAY_TIMING_LABELS: Record<CommissionPayTiming, string> = {
  OPEN: '开仓时',
  CLOSE: '平仓时',
  BOTH: '开仓和平仓时'
}

export default forwardRef<FormInstance, FeeTabProps>(({ style, onFieldsChange, onValuesChange, initialValues }, ref) => {
  const [form] = Form.useForm()
  const [ruleForm] = Form.useForm<Omit<CommissionRule, 'id'>>()
  const [rules, setRules] = useState<CommissionRule[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  // Commission sum live simulator
  const [simSymbol, setSimSymbol] = useState('Forex/EURUSD')
  const [simLots, setSimLots] = useState('2')
  const [simNotional, setSimNotional] = useState('200000')
  const [simStage, setSimStage] = useState<'OPEN' | 'CLOSE'>('OPEN')

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    if (Array.isArray(initialValues?.commissionRules)) {
      setRules(initialValues.commissionRules)
    }
  }, [initialValues])

  useEffect(() => {
    form.setFieldValue('commissionRules', rules)
    onValuesChange?.({ commissionRules: rules })
  }, [rules, form, onValuesChange])

  const simResult = useMemo(
    () =>
      calculateTotalCommission(rules, {
        symbolPath: simSymbol,
        lots: simLots,
        notionalValue: simNotional,
        pointValue: '1',
        stage: simStage
      }),
    [rules, simSymbol, simLots, simNotional, simStage]
  )

  const openAdd = () => {
    setEditingId(null)
    ruleForm.setFieldsValue({
      name: '',
      symbolPattern: '*',
      calcType: 'FIXED_AMOUNT',
      payTiming: 'BOTH',
      feeValue: '5',
      minFee: '0',
      remark: ''
    })
    setModalOpen(true)
  }

  const openEdit = (record: CommissionRule) => {
    setEditingId(record.id)
    ruleForm.setFieldsValue(record)
    setModalOpen(true)
  }

  const handleSaveRule = async () => {
    const values = await ruleForm.validateFields()
    if (editingId) {
      setRules((prev) => prev.map((r) => (r.id === editingId ? { ...values, id: editingId } : r)))
      message.success('手续费规则已更新')
    } else {
      setRules((prev) => [...prev, { ...values, id: `comm-${Date.now()}` }])
      message.success('手续费规则已添加')
    }
    setModalOpen(false)
  }

  const columns: ColumnsType<CommissionRule> = [
    { title: '规则名称', dataIndex: 'name', width: 150 },
    { title: '交易品种通配符', dataIndex: 'symbolPattern', width: 180 },
    {
      title: '计算方式',
      dataIndex: 'calcType',
      width: 150,
      render: (val: CommissionCalcType) => CALC_TYPE_LABELS[val] || val
    },
    {
      title: '支付时机',
      dataIndex: 'payTiming',
      width: 120,
      render: (val: CommissionPayTiming) => PAY_TIMING_LABELS[val] || val
    },
    { title: '手续费值', dataIndex: 'feeValue', width: 110 },
    { title: '最小手续费', dataIndex: 'minFee', width: 110, render: (v?: string) => v || '0' },
    { title: '说明', dataIndex: 'remark', ellipsis: true },
    {
      title: '操作',
      key: 'op',
      width: 120,
      render: (_, record) => (
        <Space>
          <a onClick={() => openEdit(record)}>
            <EditOutlined /> 编辑
          </a>
          <a className="text-red-600" onClick={() => setRules((prev) => prev.filter((item) => item.id !== record.id))}>
            <DeleteOutlined /> 删除
          </a>
        </Space>
      )
    }
  ]

  return (
    <Form
      form={form}
      layout="vertical"
      style={style}
      onFieldsChange={(changedFields, allFields) => onFieldsChange?.(changedFields, allFields)}
    >
      <div className="space-y-4">
        <Alert
          type="info"
          showIcon
          message="多配置手续费规则（Sum All Matching）：当一笔订单命中多条手续费配置时，最终手续费等于所有匹配配置手续费之和（配置1 + 配置2 + ...），采用高精度十进制计算。"
        />

        <div className="flex items-center justify-between flex-wrap gap-3">
          <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>
            新增手续费规则
          </Button>
          <Space wrap>
            <span className="text-xs text-gray-500">加总试算：</span>
            <Input
              size="small"
              style={{ width: 140 }}
              value={simSymbol}
              onChange={(e) => setSimSymbol(e.target.value)}
              placeholder="品种路径"
            />
            <Input size="small" style={{ width: 80 }} value={simLots} onChange={(e) => setSimLots(e.target.value)} addonAfter="手" />
            <Input
              size="small"
              style={{ width: 120 }}
              value={simNotional}
              onChange={(e) => setSimNotional(e.target.value)}
              placeholder="名义价值"
            />
            <Select
              size="small"
              style={{ width: 90 }}
              value={simStage}
              onChange={setSimStage}
              options={[
                { label: '开仓', value: 'OPEN' },
                { label: '平仓', value: 'CLOSE' }
              ]}
            />
            <Tag color="geekblue">
              命中 {simResult.breakdown.length} 条 · 总手续费：{simResult.totalFee}
            </Tag>
          </Space>
        </div>

        <Table<CommissionRule> rowKey="id" columns={columns} dataSource={rules} pagination={false} bordered size="middle" />

        <Form.Item name="commissionRules" hidden>
          <Input />
        </Form.Item>
      </div>

      <Modal
        open={modalOpen}
        title={editingId ? '编辑手续费规则' : '新增手续费规则'}
        onOk={handleSaveRule}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={ruleForm} layout="vertical">
          <Form.Item name="name" label="规则名称" rules={[{ required: true, message: '请输入规则名称' }]}>
            <Input placeholder="例如 Forex 标准手续费" />
          </Form.Item>
          <Form.Item
            name="symbolPattern"
            label="交易品种（支持通配符 * / !，多配置命中全部加总）"
            rules={[{ required: true, message: '请输入品种通配符' }]}
          >
            <Input placeholder="如 * / Forex/* / Forex/*, !Forex/USDJPY" />
          </Form.Item>
          <Form.Item name="calcType" label="手续费计算方式" rules={[{ required: true }]}>
            <Select
              options={[
                { label: '固定金额 / 手', value: 'FIXED_AMOUNT' },
                { label: '固定点数 / 手', value: 'FIXED_POINTS' },
                { label: '成交价值百分比 (%)', value: 'NOTIONAL_PCT' }
              ]}
            />
          </Form.Item>
          <Form.Item name="payTiming" label="手续费支付时机" rules={[{ required: true }]}>
            <Select
              options={[
                { label: '开仓时', value: 'OPEN' },
                { label: '平仓时', value: 'CLOSE' },
                { label: '开仓和平仓时', value: 'BOTH' }
              ]}
            />
          </Form.Item>
          <Form.Item
            name="feeValue"
            label="手续费值"
            rules={[
              { required: true, message: '请输入手续费值' },
              { pattern: /^\d+(\.\d+)?$/, message: '请输入大于等于 0 的数字' }
            ]}
          >
            <Input placeholder="例如 3.5" />
          </Form.Item>
          <Form.Item name="minFee" label="最小手续费（可选）" rules={[{ pattern: /^$|^\d+(\.\d+)?$/, message: '请输入大于等于 0 的数字' }]}>
            <Input placeholder="0" />
          </Form.Item>
          <Form.Item name="remark" label="说明">
            <Input maxLength={256} />
          </Form.Item>
        </Form>
      </Modal>
    </Form>
  )
})
