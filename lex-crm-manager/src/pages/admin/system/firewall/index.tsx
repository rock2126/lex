import { CheckCircleOutlined, PlusOutlined, ReloadOutlined, RollbackOutlined, SafetyOutlined, SaveOutlined } from '@ant-design/icons'
import { Alert, Badge, Button, Card, Col, Input, message, Modal, Popconfirm, Row, Select, Space, Table, Tag, Typography } from 'antd'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  applyFirewallRules,
  createFirewallRule,
  deleteFirewallRule,
  discardFirewallPendingChanges,
  getCurrentClientIp,
  getFirewallRuleList,
  updateFirewallBlockMessage,
  updateFirewallRule
} from '@/services/api/security'

import FirewallRuleModal from './FirewallRuleModal'
import {
  checkSelfIpLockout,
  countPendingFirewallChanges,
  DEFAULT_FIREWALL_BLOCK_MESSAGE,
  FIREWALL_ACTION_META,
  FIREWALL_BLOCK_MESSAGE_MAX_LENGTH,
  FIREWALL_SCOPE_META,
  type FirewallAction,
  type FirewallRulePayload,
  type FirewallRuleRecord,
  type FirewallScope
} from './model'
import { getFirewallColumns } from './tableConfig'

const { Text } = Typography

export default function FirewallPage() {
  const [loading, setLoading] = useState(false)
  const [rules, setRules] = useState<FirewallRuleRecord[]>([])
  const [total, setTotal] = useState(0)
  const [currentIp, setCurrentIp] = useState<string | undefined>(undefined)
  const [lastAppliedAt, setLastAppliedAt] = useState<string | undefined>(undefined)
  const [pendingBackend, setPendingBackend] = useState(false)
  const [backendMessage, setBackendMessage] = useState<string | undefined>(undefined)

  const [actionFilter, setActionFilter] = useState<FirewallAction | undefined>(undefined)
  const [scopeFilter, setScopeFilter] = useState<FirewallScope | undefined>(undefined)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [blockMessage, setBlockMessage] = useState(DEFAULT_FIREWALL_BLOCK_MESSAGE)
  const [savedBlockMessage, setSavedBlockMessage] = useState(DEFAULT_FIREWALL_BLOCK_MESSAGE)
  const [savingBlockMsg, setSavingBlockMsg] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<FirewallRuleRecord | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [applying, setApplying] = useState(false)

  const loadRules = useCallback(async () => {
    setLoading(true)
    const [listRes, ipRes] = await Promise.all([
      getFirewallRuleList({
        current: page,
        size: pageSize,
        action: actionFilter,
        scope: scopeFilter,
        keyword: keyword.trim() || undefined
      }),
      getCurrentClientIp()
    ])

    if (listRes.pendingBackend) {
      setPendingBackend(true)
      setBackendMessage(listRes.message)
      setRules([])
      setTotal(0)
    } else if (listRes.success && listRes.data) {
      setPendingBackend(false)
      setBackendMessage(undefined)
      setRules(Array.isArray(listRes.data.records) ? listRes.data.records : [])
      setTotal(Number(listRes.data.total ?? 0))
      if (listRes.data.currentIp) {
        setCurrentIp(listRes.data.currentIp)
      }
      if (typeof listRes.data.blockMessage === 'string' && listRes.data.blockMessage.length > 0) {
        setBlockMessage(listRes.data.blockMessage)
        setSavedBlockMessage(listRes.data.blockMessage)
      }
      if (listRes.data.lastAppliedAt) {
        setLastAppliedAt(listRes.data.lastAppliedAt)
      }
    } else {
      setPendingBackend(false)
      setBackendMessage(listRes.message || '加载防火墙规则失败')
    }

    if (ipRes.success && ipRes.data?.ip) {
      setCurrentIp(ipRes.data.ip)
    }
    setLoading(false)
  }, [page, pageSize, actionFilter, scopeFilter, keyword])

  useEffect(() => {
    loadRules()
  }, [loadRules])

  const pendingCount = useMemo(() => countPendingFirewallChanges(rules), [rules])

  const applyLockoutCheck = useMemo(() => checkSelfIpLockout(currentIp, rules), [currentIp, rules])

  const handleCreateOrUpdate = async (payload: FirewallRulePayload, editingId?: string) => {
    setSubmitting(true)
    const res = editingId ? await updateFirewallRule({ ...payload, id: editingId }) : await createFirewallRule(payload)
    setSubmitting(false)

    if (!res.success) {
      message.error(res.message || '保存防火墙规则失败')
      return
    }
    message.success(editingId ? '规则已更新（待点击“应用生效”）' : '规则已新增（待点击“应用生效”）')
    setModalOpen(false)
    setEditingRule(null)
    await loadRules()
  }

  const handleDeleteRule = async (record: FirewallRuleRecord) => {
    setBusyId(record.id)
    const res = await deleteFirewallRule(record.id)
    setBusyId(null)
    if (!res.success) {
      message.error(res.message || '逻辑删除防火墙规则失败')
      return
    }
    message.success('规则已标记待删除，请点击“应用生效”使变更生效')
    await loadRules()
  }

  const handleApplyRules = () => {
    if (applyLockoutCheck.lockedOut) {
      message.error(applyLockoutCheck.reason || '检测到应用后会锁定当前管理员 IP，已阻止应用')
      return
    }
    Modal.confirm({
      title: '确认应用全部待生效防火墙规则？',
      content: `当前共有 ${pendingCount} 条待应用变更（含新增/更新/逻辑删除）。应用后将立即推送至网关防火墙生效。`,
      okText: '确认应用',
      cancelText: '取消',
      onOk: async () => {
        setApplying(true)
        const res = await applyFirewallRules()
        setApplying(false)
        if (!res.success) {
          message.error(res.message || '应用防火墙规则失败')
          return
        }
        message.success('防火墙规则已成功应用生效')
        await loadRules()
      }
    })
  }

  const handleDiscardPending = async () => {
    setApplying(true)
    const res = await discardFirewallPendingChanges()
    setApplying(false)
    if (!res.success) {
      message.error(res.message || '撤销未应用变更失败')
      return
    }
    message.success('已撤销未应用的草稿变更')
    await loadRules()
  }

  const handleSaveBlockMessage = async () => {
    const trimmed = blockMessage.trim()
    if (!trimmed) {
      message.error('拦截提示语不能为空')
      return
    }
    if (trimmed.length > FIREWALL_BLOCK_MESSAGE_MAX_LENGTH) {
      message.error(`拦截提示语不能超过 ${FIREWALL_BLOCK_MESSAGE_MAX_LENGTH} 字`)
      return
    }
    setSavingBlockMsg(true)
    const res = await updateFirewallBlockMessage(trimmed)
    setSavingBlockMsg(false)
    if (!res.success) {
      message.error(res.message || '保存自定义拦截提示语失败')
      return
    }
    setSavedBlockMessage(trimmed)
    message.success('自定义拦截提示语已保存')
  }

  const columns = useMemo(
    () =>
      getFirewallColumns({
        onEdit: (record) => {
          setEditingRule(record)
          setModalOpen(true)
        },
        onDelete: handleDeleteRule,
        busyId
      }),
    [busyId]
  )

  return (
    <PageContainer pageBgColorMode="gray">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {pendingBackend ? (
          <Alert
            type="warning"
            showIcon
            message="防火墙后端服务待接入（Wave-3 `/api/blade-system/firewall/*` 返回 404）"
            description="页面已完成完整交互、IPv4/CIDR/末段范围校验、自身 IP 防误封保护及待应用发布流；待后端接口就绪后即可直接联调，当前所有写操作均保持失败关闭（不会伪造成功）。"
          />
        ) : backendMessage ? (
          <Alert type="error" showIcon message={backendMessage} />
        ) : null}

        {pendingCount > 0 ? (
          <Alert
            type={applyLockoutCheck.lockedOut ? 'error' : 'info'}
            showIcon
            message={
              <Space>
                <span>存在 {pendingCount} 条未应用的防火墙变更，点击“应用生效”后正式下发</span>
                {applyLockoutCheck.lockedOut ? <Tag color="error">命中自身 IP 防锁死拦截</Tag> : null}
              </Space>
            }
            description={applyLockoutCheck.lockedOut ? applyLockoutCheck.reason : undefined}
            action={
              <Space>
                <Popconfirm title="确认放弃所有未应用的规则草稿？" okText="放弃" cancelText="取消" onConfirm={handleDiscardPending}>
                  <Button size="small" icon={<RollbackOutlined />} loading={applying}>
                    撤销草稿
                  </Button>
                </Popconfirm>
                <Button
                  type="primary"
                  size="small"
                  icon={<CheckCircleOutlined />}
                  loading={applying}
                  disabled={applyLockoutCheck.lockedOut}
                  onClick={handleApplyRules}
                >
                  应用生效
                </Button>
              </Space>
            }
          />
        ) : null}

        <Card
          title={
            <Space>
              <SafetyOutlined />
              <span>安全防火墙规则</span>
              {currentIp ? <Tag color="blue">当前 IP：{currentIp}</Tag> : null}
              {lastAppliedAt ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  最近应用：{lastAppliedAt}
                </Text>
              ) : null}
            </Space>
          }
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={loadRules} loading={loading}>
                刷新
              </Button>
              <Badge count={pendingCount} size="small">
                <Button
                  type="default"
                  icon={<CheckCircleOutlined />}
                  disabled={pendingCount === 0 || applyLockoutCheck.lockedOut}
                  loading={applying}
                  onClick={handleApplyRules}
                >
                  应用生效
                </Button>
              </Badge>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => {
                  setEditingRule(null)
                  setModalOpen(true)
                }}
              >
                新增防火墙
              </Button>
            </Space>
          }
        >
          <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={8} md={5}>
              <Select<FirewallAction>
                allowClear
                style={{ width: '100%' }}
                placeholder="筛选动作"
                value={actionFilter}
                onChange={(val) => {
                  setActionFilter(val)
                  setPage(1)
                }}
                options={[
                  { value: 'ALWAYS_ALLOW', label: FIREWALL_ACTION_META.ALWAYS_ALLOW.label },
                  { value: 'ALLOW', label: FIREWALL_ACTION_META.ALLOW.label },
                  { value: 'DENY', label: FIREWALL_ACTION_META.DENY.label }
                ]}
              />
            </Col>
            <Col xs={24} sm={8} md={5}>
              <Select<FirewallScope>
                allowClear
                style={{ width: '100%' }}
                placeholder="筛选生效端"
                value={scopeFilter}
                onChange={(val) => {
                  setScopeFilter(val)
                  setPage(1)
                }}
                options={[
                  { value: 'CLIENT', label: FIREWALL_SCOPE_META.CLIENT.label },
                  { value: 'ADMIN', label: FIREWALL_SCOPE_META.ADMIN.label },
                  { value: 'ALL', label: FIREWALL_SCOPE_META.ALL.label }
                ]}
              />
            </Col>
            <Col xs={24} sm={8} md={8}>
              <Input.Search
                allowClear
                placeholder="搜索 IP / CIDR / 备注"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onSearch={() => {
                  setPage(1)
                  loadRules()
                }}
              />
            </Col>
          </Row>

          <Table<FirewallRuleRecord>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={rules}
            scroll={{ x: 1080 }}
            pagination={{
              current: page,
              pageSize,
              total,
              showSizeChanger: true,
              showTotal: (t) => `共 ${t} 条规则`,
              onChange: (nextPage, nextSize) => {
                setPage(nextPage)
                setPageSize(nextSize)
              }
            }}
          />
        </Card>

        <Card
          title="自定义拦截提示语"
          extra={
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={savingBlockMsg}
              disabled={blockMessage.trim() === savedBlockMessage.trim()}
              onClick={handleSaveBlockMessage}
            >
              保存提示语
            </Button>
          }
        >
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <Text type="secondary">当客户端或管理端请求命中防火墙拒绝规则时，返回给用户的统一拦截提示文案：</Text>
            <Input.TextArea
              rows={3}
              maxLength={FIREWALL_BLOCK_MESSAGE_MAX_LENGTH}
              showCount
              value={blockMessage}
              onChange={(e) => setBlockMessage(e.target.value)}
              placeholder={DEFAULT_FIREWALL_BLOCK_MESSAGE}
            />
          </Space>
        </Card>
      </Space>

      <FirewallRuleModal
        open={modalOpen}
        editingRule={editingRule}
        existingRules={rules}
        currentIp={currentIp}
        submitting={submitting}
        onCancel={() => {
          setModalOpen(false)
          setEditingRule(null)
        }}
        onSubmit={handleCreateOrUpdate}
      />
    </PageContainer>
  )
}
