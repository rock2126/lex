import { SearchOutlined } from '@ant-design/icons'
import { Alert, Badge, Collapse, Empty, Input, Modal, Space, Tag, Typography } from 'antd'
import React, { useMemo, useState } from 'react'

import { groupMatchedByCategory, parseWildcardExpression, WILDCARD_MAX_LENGTH } from '@/utils/wildcard'

import type { WildcardPreviewModalProps } from './types'

const { Text } = Typography

export const WildcardPreviewModal: React.FC<WildcardPreviewModalProps> = ({
  open,
  onClose,
  expression,
  treeData,
  title = '浏览生效品种',
  searchPlaceholder = '搜索品种代码',
  caseSensitive = false,
  maxLength = WILDCARD_MAX_LENGTH
}) => {
  const [keyword, setKeyword] = useState('')

  const parsed = useMemo(() => parseWildcardExpression(expression, maxLength), [expression, maxLength])

  const preview = useMemo(
    () => groupMatchedByCategory(treeData, expression, { caseSensitive, maxLength }),
    [treeData, expression, caseSensitive, maxLength]
  )

  const filteredGroups = useMemo(() => {
    const trimmed = keyword.trim().toLowerCase()
    if (!trimmed) {
      return preview.groups
    }
    return preview.groups
      .map((group) => ({
        category: group.category,
        items: group.items.filter((item) => item.label.toLowerCase().includes(trimmed) || item.path.toLowerCase().includes(trimmed))
      }))
      .filter((group) => group.items.length > 0)
  }, [preview.groups, keyword])

  const filteredCount = useMemo(() => filteredGroups.reduce((sum, group) => sum + group.items.length, 0), [filteredGroups])

  const collapseItems = useMemo(
    () =>
      filteredGroups.map((group) => ({
        key: group.category,
        label: (
          <Space size={8}>
            <Text strong>{group.category}</Text>
            <Badge count={group.items.length} showZero style={{ backgroundColor: '#1677ff' }} />
          </Space>
        ),
        children: (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {group.items.map((item) => (
              <Tag key={item.path} title={item.path} style={{ marginInlineEnd: 0 }}>
                {item.label}
              </Tag>
            ))}
          </div>
        )
      })),
    [filteredGroups]
  )

  const countLabel = keyword.trim() ? `生效品种（${filteredCount} / ${preview.totalMatched}）` : `生效品种（${preview.totalMatched}）`

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={680}
      destroyOnHidden
      title={
        <Space size={12}>
          <span>{title}</span>
          <Text type="secondary" style={{ fontSize: 13, fontWeight: 400 }}>
            {countLabel}
          </Text>
        </Space>
      }
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {parsed.rules.length > 0 && (
          <div
            style={{
              padding: '8px 12px',
              background: '#fafafa',
              borderRadius: 6,
              border: '1px solid #f0f0f0'
            }}
          >
            <div style={{ marginBottom: 6 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                解析规则（按顺序生效）
              </Text>
            </div>
            <Space size={[6, 6]} wrap>
              {parsed.rules.map((rule) => (
                <Tag key={`${rule.lineIndex}-${rule.raw}`} color={rule.negated ? 'error' : 'processing'}>
                  {rule.raw}
                </Tag>
              ))}
            </Space>
          </div>
        )}

        {parsed.errors.length > 0 && <Alert type="error" showIcon message={parsed.errors.map((err) => err.message).join('；')} />}

        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder={searchPlaceholder}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />

        <div style={{ maxHeight: 420, overflowY: 'auto' }}>
          {collapseItems.length > 0 ? (
            <Collapse defaultActiveKey={filteredGroups.map((g) => g.category)} items={collapseItems} size="small" />
          ) : (
            <Empty description="暂无匹配的有效品种" style={{ padding: '32px 0' }} />
          )}
        </div>
      </Space>
    </Modal>
  )
}

export default WildcardPreviewModal
