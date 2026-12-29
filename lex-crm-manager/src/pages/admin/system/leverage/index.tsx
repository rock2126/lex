import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CalculatorOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  HolderOutlined,
  PlusOutlined,
  ReloadOutlined,
  SettingOutlined,
  TeamOutlined
} from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { Alert, Button, Col, Divider, Form, Input, message, Modal, Row, Select, Space, Switch, Table, Tabs, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { WildcardCascader, type WildcardTreeNode } from '@/components/Admin/WildcardCascader'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import {
  assignLeverageRuleGroups,
  getLeverageRuleList,
  type LeverageActiveSchedule,
  type LeverageRuleSet,
  type LeverageScopeMode,
  type LeverageSymbolRule,
  type LeverageTier,
  removeLeverageRuleGroups,
  removeLeverageRuleSet,
  saveLeverageRuleSet,
  sortLeverageRuleSets
} from '@/services/api/tradeCore/leverage'
import { getSymbolPageList } from '@/services/api/tradeCore/symbol'

import {
  DEFAULT_SCHEDULE_DATE_FROM,
  DEFAULT_SCHEDULE_DATE_TO,
  evaluateTieredFloatingMargin,
  formatLeverageRuleSummary,
  formatScheduleSummary,
  LEVERAGE_MAX_RULES_PER_SET,
  LEVERAGE_MAX_TIERS_PER_RULE,
  LEVERAGE_SCOPE_LABELS,
  MONTH_NAMES,
  sortTiersAscending,
  validateLeverageRuleCap,
  validateLeverageSchedule,
  validateLeverageTiers,
  WEEKDAY_NAMES
} from './model'

const { Text } = Typography

function createEmptySchedule(): LeverageActiveSchedule {
  return {
    id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    enabled: false,
    dateFrom: DEFAULT_SCHEDULE_DATE_FROM,
    dateTo: DEFAULT_SCHEDULE_DATE_TO,
    weekdays: [],
    months: [],
    dates: [],
    timeWindows: [{ start: '00:00:00', end: '23:59:59' }]
  }
}

function createEmptyRule(): LeverageSymbolRule {
  return {
    id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    description: '',
    symbolExpression: '*',
    scope: 'volume',
    currency: '',
    tiers: [
      { id: 't-1', to: '10', initialMarginRate: '1.00', maintenanceMarginRate: '1.00' },
      { id: 't-inf', to: 'INFINITY', initialMarginRate: '4.00', maintenanceMarginRate: '4.00' }
    ],
    schedules: [createEmptySchedule()]
  }
}

export default function FloatingLeveragePage() {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [backendNotice, setBackendNotice] = useState<string | null>(null)

  const [ruleSets, setRuleSets] = useState<LeverageRuleSet[]>([])
  const [groupTreeData, setGroupTreeData] = useState<WildcardTreeNode[]>([])
  const [symbolTreeData, setSymbolTreeData] = useState<WildcardTreeNode[]>([])
  const [dragIndex, setDragIndex] = useState<number | null>(null)

  // RuleSet editor modal
  const [setModalOpen, setSetModalOpen] = useState(false)
  const [editingSetId, setEditingSetId] = useState<string | undefined>(undefined)
  const [setName, setSetName] = useState('')
  const [setDescription, setSetDescription] = useState('')
  const [setAssignedGroups, setSetAssignedGroups] = useState('')
  const [setRules, setSetRules] = useState<LeverageSymbolRule[]>([])

  // Individual rule editor modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false)
  const [editingRuleIdx, setEditingRuleIdx] = useState<number | null>(null)
  const [ruleDraft, setRuleDraft] = useState<LeverageSymbolRule>(createEmptyRule())
  const [duplicateTierBounds, setDuplicateTierBounds] = useState<string[]>([])

  // Assign groups modal
  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [assignTargetSet, setAssignTargetSet] = useState<LeverageRuleSet | null>(null)
  const [assignExpr, setAssignExpr] = useState('')

  // Margin continuation preview calculator inside rule modal
  const [calcPosUnits, setCalcPosUnits] = useState('15')
  const [calcPendUnits, setCalcPendUnits] = useState('10')
  const [calcUnitMargin, setCalcUnitMargin] = useState('1000')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [listRes, groupRes, symRes] = await Promise.all([
        getLeverageRuleList(),
        getAccountGroupPageList({ current: 1, size: 300 }).catch(() => ({ success: false, data: undefined })),
        getSymbolPageList({ current: 1, size: 500 }).catch(() => ({ success: false, data: undefined }))
      ])

      if (listRes.success && Array.isArray(listRes.data)) {
        setRuleSets([...listRes.data].sort((a, b) => a.sortOrder - b.sortOrder))
        setBackendNotice(null)
      } else {
        setBackendNotice(
          '浮动杠杆规则后端接口（/api/trade-core/coreApi/leverageRule/*）暂未部署或返回异常。所有配置、30 条上限校验、适用时段校验与保存均严格 fail-closed。'
        )
      }

      if (groupRes?.success && Array.isArray(groupRes.data?.records)) {
        const realNodes: WildcardTreeNode[] = []
        const demoNodes: WildcardTreeNode[] = []
        for (const grp of groupRes.data.records) {
          const code = String(grp.groupCode || grp.groupName || grp.id || '')
          const prefix = grp.isSimulate ? 'Demo' : 'Real'
          const path = code.includes('/') ? code : `${prefix}/${code}`
          const node: WildcardTreeNode = { key: String(grp.id || path), label: code, path, isLeaf: true }
          if (grp.isSimulate) demoNodes.push(node)
          else realNodes.push(node)
        }
        setGroupTreeData([
          { key: 'grp-real', label: 'Real', path: 'Real', children: realNodes },
          { key: 'grp-demo', label: 'Demo', path: 'Demo', children: demoNodes }
        ])
      }

      if (symRes?.success && Array.isArray(symRes.data?.records)) {
        const byCat = new Map<string, WildcardTreeNode[]>()
        for (const sym of symRes.data.records) {
          const cat = String(sym.classify || 'Forex')
          const code = String(sym.symbol || '')
          const list = byCat.get(cat) || []
          list.push({ key: `${cat}/${code}`, label: code, path: `${cat}/${code}`, isLeaf: true })
          byCat.set(cat, list)
        }
        setSymbolTreeData(
          Array.from(byCat.entries()).map(([cat, children]) => ({
            key: `cat-${cat}`,
            label: cat,
            path: cat,
            children
          }))
        )
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openSetModal = (record?: LeverageRuleSet) => {
    if (record) {
      setEditingSetId(record.id)
      setSetName(record.name)
      setSetDescription(record.description || '')
      setSetAssignedGroups(record.assignedGroups || '')
      setSetRules(record.rules.map((r) => ({ ...r, tiers: r.tiers.map((t) => ({ ...t })), schedules: r.schedules.map((s) => ({ ...s })) })))
    } else {
      setEditingSetId(undefined)
      setSetName('')
      setSetDescription('')
      setSetAssignedGroups('')
      setSetRules([])
    }
    setSetModalOpen(true)
  }

  const openRuleEditor = (idx: number | null) => {
    if (idx === null && setRules.length >= LEVERAGE_MAX_RULES_PER_SET) {
      message.error(`单个杠杆设置限制最多可配置 ${LEVERAGE_MAX_RULES_PER_SET} 条规则`)
      return
    }
    setEditingRuleIdx(idx)
    setDuplicateTierBounds([])
    if (idx !== null && setRules[idx]) {
      const existing = setRules[idx]
      setRuleDraft({
        ...existing,
        tiers: existing.tiers.map((t) => ({ ...t })),
        schedules:
          existing.schedules.length > 0
            ? existing.schedules.map((s) => ({ ...s, timeWindows: s.timeWindows.map((w) => ({ ...w })) }))
            : [createEmptySchedule()]
      })
    } else {
      setRuleDraft(createEmptyRule())
    }
    setRuleModalOpen(true)
  }

  const handleConfirmRuleDraft = () => {
    if (!ruleDraft.name.trim()) {
      message.error('请输入杠杆规则名称')
      return
    }
    if (!ruleDraft.symbolExpression.trim()) {
      message.error('请配置交易品种或通配符表达式')
      return
    }

    const tierCheck = validateLeverageTiers(ruleDraft.tiers)
    setDuplicateTierBounds(tierCheck.duplicateBounds)
    if (!tierCheck.valid) {
      message.error(tierCheck.message || '层级配置存在错误')
      return
    }

    for (const sch of ruleDraft.schedules) {
      const schCheck = validateLeverageSchedule(sch)
      if (!schCheck.valid) {
        message.error('适用时段存在错误设置（Incorrect settings），请检查星期/日期组合与时间段')
        return
      }
    }

    const normalized: LeverageSymbolRule = {
      ...ruleDraft,
      tiers: sortTiersAscending(ruleDraft.tiers).map((tier) => ({ ...tier, to: tier.to.trim() === '∞' ? 'INFINITY' : tier.to.trim() }))
    }

    setSetRules((prev) => {
      if (editingRuleIdx !== null) {
        return prev.map((r, i) => (i === editingRuleIdx ? normalized : r))
      }
      return [...prev, normalized]
    })
    setRuleModalOpen(false)
  }

  const handleSaveRuleSet = async () => {
    if (!setName.trim()) {
      message.error('请输入杠杆设置名称')
      return
    }
    const capCheck = validateLeverageRuleCap(setRules)
    if (!capCheck.valid) {
      message.error(capCheck.message)
      return
    }
    setSaving(true)
    try {
      const res = await saveLeverageRuleSet({
        id: editingSetId,
        name: setName.trim(),
        description: setDescription.trim(),
        assignedGroups: setAssignedGroups.trim(),
        rules: setRules
      })
      if (!res?.success || !res.data?.id) {
        message.error(res?.msg || '保存浮动杠杆设置失败：后端接口未响应成功')
        return
      }
      message.success('浮动杠杆已保存，下次全仓保证金计算时自动匹配')
      setSetModalOpen(false)
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteRuleSet = (record: LeverageRuleSet) => {
    const hasAssigned = Boolean(record.assignedGroups && record.assignedGroups.trim().length > 0)
    Modal.confirm({
      title: '提示',
      content: hasAssigned
        ? `确定删除「${record.name}」及其账户组配置（${record.assignedGroups}）吗？删除后下次计算将不再应用此设置。`
        : `是否确定删除该杠杆设置「${record.name}」？`,
      okText: '确定',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await removeLeverageRuleSet(record.id)
        if (!res?.success) {
          message.error(res?.msg || '删除浮动杠杆失败：后端接口未响应成功')
          return Promise.reject(new Error(res?.msg || 'delete failed'))
        }
        message.success('已删除杠杆设置')
        await loadData()
      }
    })
  }

  const handleReorderRuleSets = async (fromIdx: number, toIdx: number) => {
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= ruleSets.length || toIdx >= ruleSets.length || fromIdx === toIdx) return
    const copy = [...ruleSets]
    const [moved] = copy.splice(fromIdx, 1)
    copy.splice(toIdx, 0, moved)
    const ids = copy.map((i) => i.id)
    setSaving(true)
    try {
      const res = await sortLeverageRuleSets(ids)
      if (!res?.success) {
        message.error(res?.msg || '调整杠杆规则优先级失败：后端接口未响应成功')
        return
      }
      setRuleSets(copy.map((item, idx) => ({ ...item, sortOrder: idx + 1 })))
      message.success('优先级排序已保存')
    } finally {
      setSaving(false)
    }
  }

  const openAssignGroups = (record: LeverageRuleSet) => {
    setAssignTargetSet(record)
    setAssignExpr(record.assignedGroups || '')
    setAssignModalOpen(true)
  }

  const handleConfirmAssignGroups = async () => {
    if (!assignTargetSet) return
    setSaving(true)
    try {
      const res = await assignLeverageRuleGroups(assignTargetSet.id, assignExpr.trim())
      if (!res?.success || !res.data?.id) {
        message.error(res?.msg || '分配账户组失败：后端接口未响应成功')
        return
      }
      message.success('账户组已保存，下次全仓保证金计算时自动匹配')
      setAssignModalOpen(false)
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveGroups = (record: LeverageRuleSet) => {
    Modal.confirm({
      title: '移除账户组',
      content: `确定从杠杆设置「${record.name}」移除所有已分配账户组（${record.assignedGroups || '无'}）吗？`,
      onOk: async () => {
        const groups = record.assignedGroups
          .split(/[\n,;]+/)
          .map((g) => g.trim())
          .filter(Boolean)
        const res = await removeLeverageRuleGroups(record.id, groups)
        if (!res?.success || !res.data?.id) {
          message.error(res?.msg || '移除账户组失败：后端接口未响应成功')
          return Promise.reject(new Error(res?.msg || 'remove groups failed'))
        }
        message.success('已移除配置中的账户组')
        await loadData()
      }
    })
  }

  const moveInnerRule = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta
    if (nextIdx < 0 || nextIdx >= setRules.length) return
    setSetRules((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(idx, 1)
      copy.splice(nextIdx, 0, item)
      return copy
    })
  }

  const marginPreview = useMemo(() => {
    return evaluateTieredFloatingMargin({
      tiers: ruleDraft.tiers,
      positionUnits: calcPosUnits,
      pendingUnits: calcPendUnits,
      unitBaseMargin: calcUnitMargin
    })
  }, [ruleDraft.tiers, calcPosUnits, calcPendUnits, calcUnitMargin])

  const columns: ColumnsType<LeverageRuleSet> = [
    {
      title: '拖拽',
      key: 'drag',
      width: 56,
      align: 'center',
      render: () => <HolderOutlined style={{ cursor: 'grab', color: '#8c8c8c' }} />
    },
    {
      title: '名称',
      dataIndex: 'name',
      width: 180,
      render: (name: string, record) => (
        <Space direction="vertical" size={0}>
          <Text strong>{name}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            规则数：{record.rules.length} / {LEVERAGE_MAX_RULES_PER_SET}
          </Text>
        </Space>
      )
    },
    {
      title: '杠杆设置',
      dataIndex: 'rules',
      render: (rules: LeverageSymbolRule[]) => (
        <Text ellipsis={{ tooltip: formatLeverageRuleSummary(rules) }} style={{ maxWidth: 360 }}>
          {formatLeverageRuleSummary(rules)}
        </Text>
      )
    },
    {
      title: '交易组',
      dataIndex: 'assignedGroups',
      width: 240,
      render: (groups: string) =>
        groups ? (
          <Tag color="blue" style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {groups}
          </Tag>
        ) : (
          <Text type="secondary">未分配</Text>
        )
    },
    {
      title: '操作',
      key: 'action',
      width: 340,
      fixed: 'right',
      render: (_, record, index) => (
        <Space wrap size={4}>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openSetModal(record)}>
            编辑
          </Button>
          <Button type="link" size="small" icon={<TeamOutlined />} onClick={() => openAssignGroups(record)}>
            分配
          </Button>
          <Button type="link" size="small" disabled={!record.assignedGroups} onClick={() => handleRemoveGroups(record)}>
            移除
          </Button>
          <Button
            type="link"
            size="small"
            icon={<ArrowUpOutlined />}
            disabled={index === 0 || saving}
            onClick={() => handleReorderRuleSets(index, index - 1)}
          />
          <Button
            type="link"
            size="small"
            icon={<ArrowDownOutlined />}
            disabled={index === ruleSets.length - 1 || saving}
            onClick={() => handleReorderRuleSets(index, index + 1)}
          />
          <Button type="link" size="small" danger icon={<DeleteOutlined />} onClick={() => handleDeleteRuleSet(record)}>
            删除
          </Button>
        </Space>
      )
    }
  ]

  return (
    <PageContainer pageTitle="浮动杠杆" subTitle="配置独立浮动杠杆规则集（单集上限 30 条），支持账户组通配符与时段设置">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {backendNotice && <Alert type="warning" showIcon message="后端 Wave-3 接口状态提示" description={backendNotice} />}

        <Alert
          type="warning"
          showIcon
          message="分配账户组后，规则自动用于全仓保证金预检和成交重算。"
          description="预检先按维持倍率计算持仓，再按初始倍率接续计算挂单和新请求。维持倍率留空时该档持仓不收保证金。逐仓不受影响。"
        />

        <ProCard
          bordered
          title="杠杆设置列表"
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} loading={loading} onClick={loadData}>
                刷新
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openSetModal()}>
                新增
              </Button>
            </Space>
          }
        >
          <Table<LeverageRuleSet>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={ruleSets}
            scroll={{ x: 1050 }}
            pagination={false}
            onRow={(_record, index) => ({
              draggable: true,
              onDragStart: () => setDragIndex(index ?? null),
              onDragOver: (e) => e.preventDefault(),
              onDrop: () => {
                if (dragIndex !== null && index !== undefined && dragIndex !== index) {
                  handleReorderRuleSets(dragIndex, index)
                }
                setDragIndex(null)
              }
            })}
          />
        </ProCard>
      </Space>

      {/* 杠杆设置 Modal */}
      <Modal
        title={editingSetId ? '编辑杠杆设置' : '新增杠杆设置'}
        open={setModalOpen}
        onCancel={() => setSetModalOpen(false)}
        onOk={handleSaveRuleSet}
        confirmLoading={saving}
        width={920}
      >
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="杠杆设置名称" required style={{ marginBottom: 8 }}>
                <Input value={setName} onChange={(e) => setSetName(e.target.value)} placeholder="如：假期规则 / 夜间规则" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="说明" style={{ marginBottom: 8 }}>
                <Input value={setDescription} onChange={(e) => setSetDescription(e.target.value)} placeholder="可选说明" />
              </Form.Item>
            </Col>
          </Row>

          <div>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              分配账户组（支持通配符 * 与 !）
            </Text>
            <WildcardCascader
              treeData={groupTreeData}
              value={setAssignedGroups}
              onChange={setSetAssignedGroups}
              multiple
              previewModalTitle="浏览匹配账户组"
              placeholder="例如：Real/forex-usd, Real/metals-usd, !Real/VIP*"
            />
          </div>

          <ProCard
            bordered
            size="small"
            title={`杠杆规则列表 (${setRules.length} / ${LEVERAGE_MAX_RULES_PER_SET})`}
            extra={
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                disabled={setRules.length >= LEVERAGE_MAX_RULES_PER_SET}
                onClick={() => openRuleEditor(null)}
              >
                添加杠杆规则
              </Button>
            }
          >
            <Table<LeverageSymbolRule>
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={setRules}
              columns={[
                { title: '名称', dataIndex: 'name', width: 150 },
                { title: '交易品种', dataIndex: 'symbolExpression', width: 160 },
                {
                  title: '范围',
                  dataIndex: 'scope',
                  width: 140,
                  render: (s: LeverageScopeMode) => LEVERAGE_SCOPE_LABELS[s]
                },
                { title: '货币', dataIndex: 'currency', width: 90, render: (v?: string) => v || '账户货币' },
                {
                  title: '等级 / 适用时段',
                  key: 'tiers',
                  render: (_, r) => (
                    <Space direction="vertical" size={2}>
                      <Text style={{ fontSize: 12 }}>
                        {r.tiers
                          .map((t) => `${t.to === 'INFINITY' ? '∞' : t.to}(${t.initialMarginRate}/${t.maintenanceMarginRate || '0'})`)
                          .join(' ; ')}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 11 }}>
                        {r.schedules.some((s) => s.enabled)
                          ? `已配置 ${r.schedules.filter((s) => s.enabled).length} 条适用时段`
                          : '未限制时段'}
                      </Text>
                    </Space>
                  )
                },
                {
                  title: '操作',
                  key: 'op',
                  width: 170,
                  render: (_, _r, idx) => (
                    <Space size={4}>
                      <Button type="link" size="small" onClick={() => openRuleEditor(idx)}>
                        编辑
                      </Button>
                      <Button
                        type="link"
                        size="small"
                        icon={<ArrowUpOutlined />}
                        disabled={idx === 0}
                        onClick={() => moveInnerRule(idx, -1)}
                      />
                      <Button
                        type="link"
                        size="small"
                        icon={<ArrowDownOutlined />}
                        disabled={idx === setRules.length - 1}
                        onClick={() => moveInnerRule(idx, 1)}
                      />
                      <Button
                        type="link"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() => setSetRules((prev) => prev.filter((_, i) => i !== idx))}
                      />
                    </Space>
                  )
                }
              ]}
            />
          </ProCard>
        </Space>
      </Modal>

      {/* 单条杠杆规则 Modal */}
      <Modal
        title={editingRuleIdx !== null ? '编辑杠杆规则' : '新增杠杆规则'}
        open={ruleModalOpen}
        onCancel={() => setRuleModalOpen(false)}
        onOk={handleConfirmRuleDraft}
        width={880}
      >
        <Tabs
          items={[
            {
              key: 'general',
              label: (
                <Space size={6}>
                  <SettingOutlined />
                  <span>常规配置</span>
                </Space>
              ),
              children: (
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  <Row gutter={12}>
                    <Col span={12}>
                      <Form.Item label="规则名称" required style={{ marginBottom: 8 }}>
                        <Input
                          value={ruleDraft.name}
                          onChange={(e) => setRuleDraft((p) => ({ ...p, name: e.target.value }))}
                          placeholder="如：外汇假期规则"
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="说明" style={{ marginBottom: 8 }}>
                        <Input
                          value={ruleDraft.description}
                          onChange={(e) => setRuleDraft((p) => ({ ...p, description: e.target.value }))}
                          placeholder="建议详细说明规则用途"
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <div>
                    <Text strong style={{ display: 'block', marginBottom: 4 }}>
                      交易品种（支持通配符，如 Forex/*, XAUUSD）
                    </Text>
                    <WildcardCascader
                      treeData={symbolTreeData}
                      value={ruleDraft.symbolExpression}
                      onChange={(val) => setRuleDraft((p) => ({ ...p, symbolExpression: val }))}
                      multiple
                      previewModalTitle="浏览匹配品种"
                      placeholder="输入或选择交易品种（默认 *）"
                    />
                  </div>

                  <Row gutter={12}>
                    <Col span={12}>
                      <Form.Item label="范围" required style={{ marginBottom: 8 }}>
                        <Select
                          value={ruleDraft.scope}
                          onChange={(scope: LeverageScopeMode) => setRuleDraft((p) => ({ ...p, scope }))}
                          options={(Object.keys(LEVERAGE_SCOPE_LABELS) as LeverageScopeMode[]).map((k) => ({
                            value: k,
                            label: LEVERAGE_SCOPE_LABELS[k]
                          }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="货币（名义价值单位）" extra="为空时默认以账户货币为单位" style={{ marginBottom: 8 }}>
                        <Input
                          value={ruleDraft.currency}
                          onChange={(e) => setRuleDraft((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                          placeholder="USD / EUR / 留空默认账户货币"
                          disabled={ruleDraft.scope === 'volume' || ruleDraft.scope === 'symbol_volume'}
                        />
                      </Form.Item>
                    </Col>
                  </Row>

                  <ProCard
                    bordered
                    size="small"
                    title={`阶梯保证金率（左开右闭 (prev, to]，最多 ${LEVERAGE_MAX_TIERS_PER_RULE} 条）`}
                    extra={
                      <Button
                        size="small"
                        type="dashed"
                        icon={<PlusOutlined />}
                        disabled={ruleDraft.tiers.length >= LEVERAGE_MAX_TIERS_PER_RULE}
                        onClick={() =>
                          setRuleDraft((p) => ({
                            ...p,
                            tiers: [...p.tiers, { id: `t-${Date.now()}`, to: '20', initialMarginRate: '2.00', maintenanceMarginRate: '' }]
                          }))
                        }
                      >
                        添加层级
                      </Button>
                    }
                  >
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      {ruleDraft.tiers.map((tier, idx) => {
                        const normTo = tier.to.trim().toUpperCase() === '∞' ? 'INFINITY' : tier.to.trim()
                        const isDup = duplicateTierBounds.includes(normTo)
                        return (
                          <Row gutter={8} align="middle" key={tier.id}>
                            <Col span={7}>
                              <Input
                                status={isDup ? 'error' : undefined}
                                addonBefore="到"
                                value={tier.to}
                                placeholder="数值或 INFINITY"
                                onChange={(e) => {
                                  const val = e.target.value
                                  setRuleDraft((p) => ({
                                    ...p,
                                    tiers: p.tiers.map((t, i) => (i === idx ? { ...t, to: val } : t))
                                  }))
                                }}
                              />
                            </Col>
                            <Col span={7}>
                              <Input
                                addonBefore="初始倍率"
                                value={tier.initialMarginRate}
                                placeholder="1.00"
                                onChange={(e) => {
                                  const val = e.target.value
                                  setRuleDraft((p) => ({
                                    ...p,
                                    tiers: p.tiers.map((t, i) => (i === idx ? { ...t, initialMarginRate: val } : t))
                                  }))
                                }}
                              />
                            </Col>
                            <Col span={8}>
                              <Input
                                addonBefore="维持倍率"
                                value={tier.maintenanceMarginRate}
                                placeholder="留空表示不收取"
                                onChange={(e) => {
                                  const val = e.target.value
                                  setRuleDraft((p) => ({
                                    ...p,
                                    tiers: p.tiers.map((t, i) => (i === idx ? { ...t, maintenanceMarginRate: val } : t))
                                  }))
                                }}
                              />
                            </Col>
                            <Col span={2}>
                              <Button
                                type="text"
                                danger
                                icon={<DeleteOutlined />}
                                disabled={ruleDraft.tiers.length <= 1}
                                onClick={() => setRuleDraft((p) => ({ ...p, tiers: p.tiers.filter((_, i) => i !== idx) }))}
                              />
                            </Col>
                          </Row>
                        )
                      })}
                      {duplicateTierBounds.length > 0 && <Text type="danger">当前配置中存在重复的上限值（已标红）。</Text>}
                    </Space>
                  </ProCard>

                  {/* 挂单续层实时试算 */}
                  <ProCard
                    bordered
                    size="small"
                    title={
                      <Space size={6}>
                        <CalculatorOutlined />
                        <span>20250805 挂单续层保证金试算</span>
                      </Space>
                    }
                  >
                    <Row gutter={8} style={{ marginBottom: 8 }}>
                      <Col span={8}>
                        <Input addonBefore="持仓量" value={calcPosUnits} onChange={(e) => setCalcPosUnits(e.target.value)} />
                      </Col>
                      <Col span={8}>
                        <Input addonBefore="挂单量" value={calcPendUnits} onChange={(e) => setCalcPendUnits(e.target.value)} />
                      </Col>
                      <Col span={8}>
                        <Input addonBefore="单位基础保证金" value={calcUnitMargin} onChange={(e) => setCalcUnitMargin(e.target.value)} />
                      </Col>
                    </Row>
                    <Space size={16}>
                      <Text>
                        持仓保证金：<Text strong>{marginPreview.positionMargin}</Text>
                      </Text>
                      <Text>
                        挂单续层保证金：<Text strong>{marginPreview.pendingMargin}</Text>
                      </Text>
                      <Text>
                        合计：<Tag color="blue">{marginPreview.totalMargin}</Tag>
                      </Text>
                    </Space>
                  </ProCard>
                </Space>
              )
            },
            {
              key: 'schedule',
              label: (
                <Space size={6}>
                  <ClockCircleOutlined />
                  <span>适用时段</span>
                </Space>
              ),
              children: (
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  <Alert
                    type="info"
                    showIcon
                    message="未启用任何时段时全天适用。时段重叠时，同一设置内最后一条匹配规则优先。"
                    description="允许：全选(All)、单选星期/月/日、月+星期、月+日；禁止：星期+日、星期+月+日（提示 Incorrect settings）。"
                  />

                  {ruleDraft.schedules.map((sch, idx) => {
                    const check = validateLeverageSchedule(sch)
                    return (
                      <ProCard
                        key={sch.id}
                        bordered
                        size="small"
                        title={`适用时段 #${idx + 1}`}
                        extra={
                          <Space>
                            <Switch
                              checked={sch.enabled}
                              checkedChildren="选中"
                              unCheckedChildren="未选"
                              onChange={(enabled) =>
                                setRuleDraft((p) => ({
                                  ...p,
                                  schedules: p.schedules.map((s, i) => (i === idx ? { ...s, enabled } : s))
                                }))
                              }
                            />
                            <Button
                              size="small"
                              icon={<CopyOutlined />}
                              onClick={() =>
                                setRuleDraft((p) => ({
                                  ...p,
                                  schedules: [
                                    ...p.schedules,
                                    { ...sch, id: `sch-${Date.now()}`, timeWindows: sch.timeWindows.map((w) => ({ ...w })) }
                                  ]
                                }))
                              }
                            >
                              复制
                            </Button>
                            {ruleDraft.schedules.length > 1 && (
                              <Button
                                size="small"
                                danger
                                icon={<DeleteOutlined />}
                                onClick={() => setRuleDraft((p) => ({ ...p, schedules: p.schedules.filter((_, i) => i !== idx) }))}
                              />
                            )}
                          </Space>
                        }
                      >
                        <Space direction="vertical" size={8} style={{ width: '100%' }}>
                          <Row gutter={8}>
                            <Col span={12}>
                              <Input
                                addonBefore="开始日期"
                                value={sch.dateFrom}
                                placeholder={DEFAULT_SCHEDULE_DATE_FROM}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setRuleDraft((p) => ({
                                    ...p,
                                    schedules: p.schedules.map((s, i) => (i === idx ? { ...s, dateFrom: val } : s))
                                  }))
                                }}
                              />
                            </Col>
                            <Col span={12}>
                              <Input
                                addonBefore="结束日期"
                                value={sch.dateTo}
                                placeholder={DEFAULT_SCHEDULE_DATE_TO}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setRuleDraft((p) => ({
                                    ...p,
                                    schedules: p.schedules.map((s, i) => (i === idx ? { ...s, dateTo: val } : s))
                                  }))
                                }}
                              />
                            </Col>
                          </Row>

                          <Row gutter={8}>
                            <Col span={8}>
                              <Select
                                mode="multiple"
                                allowClear
                                placeholder="All weeks"
                                style={{ width: '100%' }}
                                value={sch.weekdays}
                                options={WEEKDAY_NAMES.map((name, wd) => ({ value: wd, label: name }))}
                                onChange={(weekdays) =>
                                  setRuleDraft((p) => ({
                                    ...p,
                                    schedules: p.schedules.map((s, i) => (i === idx ? { ...s, weekdays } : s))
                                  }))
                                }
                              />
                            </Col>
                            <Col span={8}>
                              <Select
                                mode="multiple"
                                allowClear
                                placeholder="All months"
                                style={{ width: '100%' }}
                                value={sch.months}
                                options={MONTH_NAMES.map((name, mIdx) => ({ value: mIdx + 1, label: name }))}
                                onChange={(months) =>
                                  setRuleDraft((p) => ({
                                    ...p,
                                    schedules: p.schedules.map((s, i) => (i === idx ? { ...s, months } : s))
                                  }))
                                }
                              />
                            </Col>
                            <Col span={8}>
                              <Select
                                mode="multiple"
                                allowClear
                                placeholder="All dates"
                                style={{ width: '100%' }}
                                value={sch.dates}
                                options={Array.from({ length: 31 }, (_, d) => ({ value: d + 1, label: `${d + 1}日` }))}
                                onChange={(dates) =>
                                  setRuleDraft((p) => ({
                                    ...p,
                                    schedules: p.schedules.map((s, i) => (i === idx ? { ...s, dates } : s))
                                  }))
                                }
                              />
                            </Col>
                          </Row>

                          <Divider style={{ margin: '6px 0' }} />

                          {sch.timeWindows.map((win, wIdx) => (
                            <Row gutter={8} key={`${sch.id}-w-${wIdx}`} align="middle">
                              <Col span={10}>
                                <Input
                                  addonBefore="开始"
                                  value={win.start}
                                  placeholder="00:00:00"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setRuleDraft((p) => ({
                                      ...p,
                                      schedules: p.schedules.map((s, i) =>
                                        i === idx
                                          ? { ...s, timeWindows: s.timeWindows.map((w, wi) => (wi === wIdx ? { ...w, start: val } : w)) }
                                          : s
                                      )
                                    }))
                                  }}
                                />
                              </Col>
                              <Col span={10}>
                                <Input
                                  addonBefore="结束"
                                  value={win.end}
                                  placeholder="23:59:59"
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setRuleDraft((p) => ({
                                      ...p,
                                      schedules: p.schedules.map((s, i) =>
                                        i === idx
                                          ? { ...s, timeWindows: s.timeWindows.map((w, wi) => (wi === wIdx ? { ...w, end: val } : w)) }
                                          : s
                                      )
                                    }))
                                  }}
                                />
                              </Col>
                              <Col span={4}>
                                {sch.timeWindows.length > 1 && (
                                  <Button
                                    type="link"
                                    danger
                                    size="small"
                                    onClick={() =>
                                      setRuleDraft((p) => ({
                                        ...p,
                                        schedules: p.schedules.map((s, i) =>
                                          i === idx ? { ...s, timeWindows: s.timeWindows.filter((_, wi) => wi !== wIdx) } : s
                                        )
                                      }))
                                    }
                                  >
                                    删除
                                  </Button>
                                )}
                              </Col>
                            </Row>
                          ))}

                          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                            <Button
                              type="dashed"
                              size="small"
                              icon={<PlusOutlined />}
                              onClick={() =>
                                setRuleDraft((p) => ({
                                  ...p,
                                  schedules: p.schedules.map((s, i) =>
                                    i === idx ? { ...s, timeWindows: [...s.timeWindows, { start: '09:00:00', end: '18:00:00' }] } : s
                                  )
                                }))
                              }
                            >
                              + Add time
                            </Button>
                            {check.valid ? (
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                {formatScheduleSummary(sch)}
                              </Text>
                            ) : (
                              <Text type="danger" strong>
                                Incorrect settings
                              </Text>
                            )}
                          </Space>
                        </Space>
                      </ProCard>
                    )
                  })}

                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => setRuleDraft((p) => ({ ...p, schedules: [...p.schedules, createEmptySchedule()] }))}
                  >
                    添加适用时段组
                  </Button>
                </Space>
              )
            }
          ]}
        />
      </Modal>

      {/* 分配账户组 Modal */}
      <Modal
        title={`分配账户组 — ${assignTargetSet?.name || ''}`}
        open={assignModalOpen}
        onCancel={() => setAssignModalOpen(false)}
        onOk={handleConfirmAssignGroups}
        confirmLoading={saving}
        width={680}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Text type="secondary">支持勾选账户组目录或直接输入通配符表达式（如 Real/*, !Real/VIP*）。</Text>
          <WildcardCascader
            treeData={groupTreeData}
            value={assignExpr}
            onChange={setAssignExpr}
            multiple
            previewModalTitle="浏览已分配账户组"
          />
        </Space>
      </Modal>
    </PageContainer>
  )
}
