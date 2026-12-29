import { DeleteOutlined, FilterOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons'
import {
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Input,
  List,
  message as antdMessage,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Tag,
  Typography
} from 'antd'
import { useEffect, useMemo, useState } from 'react'

import { message } from '@/utils/message'

import {
  ADVANCED_FILTER_CRITERIA,
  type AdvancedFilterCondition,
  type AdvancedFilterField,
  type AdvancedFilterGroup,
  type AdvancedFilterOperator,
  MAX_FILTER_PRESETS,
  MAX_PRESET_NAME_LENGTH,
  MAX_SUB_CONDITIONS_PER_FIELD,
  removeFilterPreset,
  type SavedFilterPreset,
  upsertFilterPreset,
  validateFilterPreset
} from '../../parityUtils'

const OPERATOR_LABELS: Record<AdvancedFilterOperator, string> = {
  eq: '=',
  neq: '!=',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
  between: '在范围内'
}

type Props = {
  open: boolean
  presets: SavedFilterPreset[]
  activePresetId: string | null
  activeGroups: AdvancedFilterGroup[]
  onClose: () => void
  onPresetsChange: (presets: SavedFilterPreset[]) => void
  onApply: (groups: AdvancedFilterGroup[], presetId: string | null) => void
}

function makeConditionId(): string {
  return `cond_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

function createEmptyCondition(field: AdvancedFilterField): AdvancedFilterCondition {
  const meta = ADVANCED_FILTER_CRITERIA.find((c) => c.field === field)
  const defaultOp: AdvancedFilterOperator = meta?.operators[0] ?? 'eq'
  return {
    id: makeConditionId(),
    field,
    operator: defaultOp,
    value: '',
    valueTo: defaultOp === 'between' ? '' : undefined
  }
}

export default function AdvancedFilterModal({ open, presets, activePresetId, activeGroups, onClose, onPresetsChange, onApply }: Props) {
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(activePresetId)
  const [presetName, setPresetName] = useState<string>('')
  const [groups, setGroups] = useState<AdvancedFilterGroup[]>(activeGroups)

  useEffect(() => {
    if (!open) return
    setSelectedPresetId(activePresetId)
    if (activePresetId) {
      const found = presets.find((p) => p.id === activePresetId)
      if (found) {
        setPresetName(found.name)
        setGroups(found.groups)
        return
      }
    }
    setPresetName('')
    setGroups(activeGroups)
  }, [open, activePresetId, activeGroups, presets])

  const usedFields = useMemo(() => new Set(groups.map((g) => g.field)), [groups])
  const availableCriteria = useMemo(() => ADVANCED_FILTER_CRITERIA.filter((c) => !usedFields.has(c.field)), [usedFields])

  const handleSelectPreset = (preset: SavedFilterPreset | null) => {
    if (!preset) {
      setSelectedPresetId(null)
      setPresetName('')
      setGroups([])
      return
    }
    setSelectedPresetId(preset.id)
    setPresetName(preset.name)
    setGroups(preset.groups)
  }

  const handleAddGroup = () => {
    const next = availableCriteria[0]
    if (!next) {
      message.info('已添加所有可用条件类型')
      return
    }
    setGroups((prev) => [
      ...prev,
      {
        field: next.field,
        primary: createEmptyCondition(next.field),
        subConditions: []
      }
    ])
  }

  const handleRemoveGroup = (field: AdvancedFilterField) => {
    setGroups((prev) => prev.filter((g) => g.field !== field))
  }

  const handleChangeGroupField = (oldField: AdvancedFilterField, newField: AdvancedFilterField) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.field === oldField
          ? {
              field: newField,
              primary: createEmptyCondition(newField),
              subConditions: []
            }
          : g
      )
    )
  }

  const handleUpdateCondition = (field: AdvancedFilterField, condId: string, patch: Partial<AdvancedFilterCondition>) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.field !== field) return g
        if (g.primary.id === condId) {
          return { ...g, primary: { ...g.primary, ...patch } }
        }
        return {
          ...g,
          subConditions: g.subConditions.map((sub) => (sub.id === condId ? { ...sub, ...patch } : sub))
        }
      })
    )
  }

  const handleAddSubCondition = (field: AdvancedFilterField) => {
    setGroups((prev) =>
      prev.map((g) => {
        if (g.field !== field) return g
        if (g.subConditions.length >= MAX_SUB_CONDITIONS_PER_FIELD) return g
        return {
          ...g,
          subConditions: [...g.subConditions, createEmptyCondition(field)]
        }
      })
    )
  }

  const handleRemoveSubCondition = (field: AdvancedFilterField, condId: string) => {
    setGroups((prev) =>
      prev.map((g) => (g.field === field ? { ...g, subConditions: g.subConditions.filter((sub) => sub.id !== condId) } : g))
    )
  }

  const handleSavePreset = () => {
    const id = selectedPresetId || `preset_${Date.now()}`
    const draft: SavedFilterPreset = {
      id,
      name: presetName.trim(),
      groups,
      updatedAt: new Date().toISOString()
    }
    const result = upsertFilterPreset(presets, draft)
    if (!result.ok) {
      antdMessage.error(result.message || '保存筛选器失败')
      return
    }
    onPresetsChange(result.presets)
    setSelectedPresetId(id)
    message.info('筛选器已保存')
  }

  const handleDeletePreset = (id: string) => {
    const next = removeFilterPreset(presets, id)
    onPresetsChange(next)
    if (selectedPresetId === id) {
      setSelectedPresetId(null)
      setPresetName('')
      setGroups([])
    }
    message.info('筛选器已删除')
  }

  const handleApply = () => {
    if (groups.length > 0) {
      const check = validateFilterPreset({ name: presetName.trim() || '临时筛选', groups }, presets.length, true)
      if (!check.valid) {
        antdMessage.error(check.message || '请检查筛选条件')
        return
      }
    }
    onApply(groups, selectedPresetId)
    onClose()
  }

  const renderConditionRow = (group: AdvancedFilterGroup, cond: AdvancedFilterCondition, isPrimary: boolean) => {
    const meta = ADVANCED_FILTER_CRITERIA.find((c) => c.field === group.field)
    const allowedOps = meta?.operators || (['eq'] as const)
    const fieldOptions = ADVANCED_FILTER_CRITERIA.filter((c) => c.field === group.field || !usedFields.has(c.field)).map((c) => ({
      label: c.labelZh,
      value: c.field
    }))

    return (
      <Row gutter={8} align="middle" key={cond.id} className="mb-2">
        <Col span={6}>
          {isPrimary ? (
            <Select
              style={{ width: '100%' }}
              value={group.field}
              options={fieldOptions}
              onChange={(nextField) => handleChangeGroupField(group.field, nextField)}
            />
          ) : (
            <Tag color="blue">OR 子条件</Tag>
          )}
        </Col>
        <Col span={5}>
          <Select
            style={{ width: '100%' }}
            value={cond.operator}
            options={allowedOps.map((op) => ({ label: OPERATOR_LABELS[op], value: op }))}
            onChange={(op) =>
              handleUpdateCondition(group.field, cond.id, {
                operator: op,
                valueTo: op === 'between' ? cond.valueTo ?? '' : undefined
              })
            }
          />
        </Col>
        <Col span={cond.operator === 'between' ? 5 : 10}>
          <Input
            placeholder={
              meta?.kind === 'wildcard'
                ? '如 Real/*, !Real/VIP'
                : meta?.kind === 'dateRange'
                ? 'YYYY-MM-DD HH:mm:ss'
                : meta?.kind === 'numeric'
                ? '支持负值及最多8位小数'
                : '多个值用逗号分隔'
            }
            value={cond.value}
            onChange={(e) => handleUpdateCondition(group.field, cond.id, { value: e.target.value })}
          />
        </Col>
        {cond.operator === 'between' && (
          <Col span={5}>
            <Input
              placeholder="结束值"
              value={cond.valueTo || ''}
              onChange={(e) => handleUpdateCondition(group.field, cond.id, { valueTo: e.target.value })}
            />
          </Col>
        )}
        <Col span={3}>
          <Space size={4}>
            {isPrimary ? (
              <>
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  disabled={group.subConditions.length >= MAX_SUB_CONDITIONS_PER_FIELD}
                  title="新增 OR 子条件（最多2个）"
                  onClick={() => handleAddSubCondition(group.field)}
                />
                <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleRemoveGroup(group.field)} />
              </>
            ) : (
              <Button size="small" danger icon={<DeleteOutlined />} onClick={() => handleRemoveSubCondition(group.field, cond.id)} />
            )}
          </Space>
        </Col>
      </Row>
    )
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={980}
      title={
        <Space>
          <FilterOutlined />
          <span>高级筛选</span>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            不同条件类型之间为 AND，同一类型最多 1 个主条件 + 2 个 OR 子条件；最多保存 {MAX_FILTER_PRESETS} 个筛选器
          </Typography.Text>
        </Space>
      }
      footer={
        <Space style={{ width: '100%', justifyContent: 'space-between' }}>
          <Button
            onClick={() => {
              setSelectedPresetId(null)
              setPresetName('')
              setGroups([])
              onApply([], null)
              onClose()
            }}
          >
            恢复默认筛选器
          </Button>
          <Space>
            <Button onClick={onClose}>取消</Button>
            <Button icon={<SaveOutlined />} onClick={handleSavePreset}>
              保存筛选器
            </Button>
            <Button type="primary" onClick={handleApply}>
              应用筛选
            </Button>
          </Space>
        </Space>
      }
    >
      <Row gutter={16}>
        <Col span={7}>
          <Card
            size="small"
            title={`已保存筛选器 (${presets.length}/${MAX_FILTER_PRESETS})`}
            extra={
              <Button
                size="small"
                type="link"
                disabled={presets.length >= MAX_FILTER_PRESETS}
                onClick={() => {
                  setSelectedPresetId(null)
                  setPresetName(`自定义筛选 ${presets.length + 1}`)
                  setGroups([])
                }}
              >
                + 新增
              </Button>
            }
          >
            <List
              size="small"
              dataSource={[{ id: '__default__', name: '默认筛选器', groups: [], updatedAt: '' }, ...presets]}
              renderItem={(item) => {
                const isDefault = item.id === '__default__'
                const isSelected = isDefault ? selectedPresetId === null : selectedPresetId === item.id
                return (
                  <List.Item
                    style={{
                      cursor: 'pointer',
                      paddingInline: 8,
                      borderRadius: 6,
                      backgroundColor: isSelected ? 'var(--crm-tab-active-bg)' : undefined
                    }}
                    onClick={() => handleSelectPreset(isDefault ? null : item)}
                    actions={
                      isDefault
                        ? undefined
                        : [
                            <Popconfirm
                              key="del"
                              title="确认删除该筛选器？"
                              onConfirm={(e) => {
                                e?.stopPropagation()
                                handleDeletePreset(item.id)
                              }}
                            >
                              <DeleteOutlined style={{ color: 'var(--crm-danger-color)' }} onClick={(e) => e.stopPropagation()} />
                            </Popconfirm>
                          ]
                    }
                  >
                    <Typography.Text ellipsis style={{ maxWidth: 150 }}>
                      {item.name}
                    </Typography.Text>
                  </List.Item>
                )
              }}
            />
          </Card>
        </Col>
        <Col span={17}>
          <Space style={{ width: '100%', marginBottom: 12 }} direction="vertical">
            <Input
              addonBefore="筛选器名称"
              maxLength={MAX_PRESET_NAME_LENGTH}
              showCount
              placeholder="输入筛选器名称（最多 100 字符）"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
            />
          </Space>
          <Divider style={{ margin: '8px 0 12px' }} />
          {groups.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无筛选条件，点击下方按钮添加" />
          ) : (
            groups.map((group, idx) => (
              <Card
                key={group.field}
                size="small"
                className="mb-2"
                title={
                  <Space size={6}>
                    {idx > 0 && <Tag color="geekblue">AND</Tag>}
                    <span>{ADVANCED_FILTER_CRITERIA.find((c) => c.field === group.field)?.labelZh}</span>
                  </Space>
                }
              >
                {renderConditionRow(group, group.primary, true)}
                {group.subConditions.map((sub) => renderConditionRow(group, sub, false))}
              </Card>
            ))
          )}
          <Button type="dashed" block icon={<PlusOutlined />} disabled={availableCriteria.length === 0} onClick={handleAddGroup}>
            添加条件类型（AND）
          </Button>
        </Col>
      </Row>
    </Modal>
  )
}
