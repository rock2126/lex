import { CopyOutlined, KeyOutlined, LockOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Descriptions,
  Divider,
  Form,
  Input,
  message,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Tag,
  Typography
} from 'antd'
import React, { useEffect, useState } from 'react'

import { WildcardCascader, type WildcardTreeNode } from '@/components/Admin/WildcardCascader'
import { flattenLeafNodes } from '@/utils/wildcard'

import {
  type ActionPermissionMatrix,
  API_KEY_NAME_MAX_LENGTH,
  API_KEY_REMARK_MAX_LENGTH,
  type ApiKeyActionVerb,
  createDefaultActionPermissions,
  DEFAULT_MANAGER_ALLOW_TRADE_REQUEST,
  DEFAULT_SYMBOL_GROUP_SCOPE,
  formatCreatorDisplay,
  formatTradeInstructionLabel,
  type ManagerApiKeyPayload,
  type ManagerApiKeyRecord,
  type ManagerApiKeyType,
  normalizeActionPermissions,
  normalizeManagerSymbolGroupScope,
  ORDER_TYPES,
  parseIpWhitelistInput,
  READ_ONLY_ACTION_PERMISSIONS,
  READ_WRITE_ACTION_PERMISSIONS,
  TRADE_INSTRUCTIONS,
  type TradingPermissions,
  validateApiKeyIpWhitelist,
  validateApiKeyScopeExpression,
  validateApiKeyWebhookUrl,
  validateManagerApiKeyPayload
} from './model'

const { Text } = Typography

export interface ManagerApiKeyModalProps {
  open: boolean
  keyType: ManagerApiKeyType
  editingRecord: ManagerApiKeyRecord | null
  accountGroupTree: readonly WildcardTreeNode[]
  symbolGroupTree: readonly WildcardTreeNode[]
  submitting: boolean
  onCancel: () => void
  onSubmit: (payload: ManagerApiKeyPayload, editingId?: string) => Promise<void>
}

interface ManagerApiKeyFormValues extends TradingPermissions {
  name: string
  statusEnabled: boolean
  remark?: string
  accountGroupScope: string
  allowTradeRequest: boolean
  restrictSpecificAccounts: boolean
  allowedAccountIds?: string
  excludedAccountIds?: string
  symbolGroupScope?: string
  ipWhitelistText: string
  webhookUrl?: string
}

const KEY_TYPE_OPTIONS: { value: ManagerApiKeyType; label: string }[] = [
  { value: 'MANAGER', label: 'Manager' },
  { value: 'TRADING', label: 'Trading' }
]

export const ManagerApiKeyModal: React.FC<ManagerApiKeyModalProps> = ({
  open,
  keyType,
  editingRecord,
  accountGroupTree,
  symbolGroupTree,
  submitting,
  onCancel,
  onSubmit
}) => {
  const [form] = Form.useForm<ManagerApiKeyFormValues>()
  const [selectedType, setSelectedType] = useState<ManagerApiKeyType>(editingRecord?.type ?? keyType)
  const [actionPermissions, setActionPermissions] = useState<ActionPermissionMatrix>(createDefaultActionPermissions)

  const activeType: ManagerApiKeyType = editingRecord ? editingRecord.type : selectedType
  const isTrading = activeType === 'TRADING'
  const typeLabel = isTrading ? 'Trading' : 'Manager'
  const restrictSpecificAccounts = Form.useWatch('restrictSpecificAccounts', form) ?? false

  useEffect(() => {
    if (!open) return
    const initialType: ManagerApiKeyType = editingRecord?.type ?? keyType
    setSelectedType(initialType)
    const manager = editingRecord?.type === 'MANAGER' ? editingRecord : null
    const trading = editingRecord?.type === 'TRADING' ? editingRecord : null
    const initialIsTrading = initialType === 'TRADING'

    form.setFieldsValue({
      name: editingRecord?.name ?? '',
      statusEnabled: !editingRecord || editingRecord.status === 'ENABLED',
      remark: editingRecord?.remark ?? '',
      defaultAccountGroup: trading?.defaultAccountGroup ?? '',
      tradeInstructions: trading?.tradeInstructions ?? [],
      orderTypes: trading?.orderTypes ?? [],
      allowCreateAccount: trading?.allowCreateAccount ?? false,
      accountGroupScope: editingRecord?.accountGroupScope ?? (initialIsTrading ? '' : '*'),
      allowTradeRequest: manager ? manager.allowTradeRequest : DEFAULT_MANAGER_ALLOW_TRADE_REQUEST,
      restrictSpecificAccounts: manager?.restrictSpecificAccounts ?? false,
      allowedAccountIds: editingRecord?.allowedAccountIds ?? '',
      excludedAccountIds: editingRecord?.excludedAccountIds ?? '',
      symbolGroupScope: manager ? normalizeManagerSymbolGroupScope(manager.symbolGroupScope) : DEFAULT_SYMBOL_GROUP_SCOPE,
      ipWhitelistText: (editingRecord?.ipWhitelist ?? []).join('\n'),
      webhookUrl: editingRecord?.webhookUrl ?? ''
    })
    setActionPermissions(manager ? normalizeActionPermissions(manager.actionPermissions ?? {}) : createDefaultActionPermissions())
  }, [open, editingRecord, form, keyType])

  const handleCreateTypeChange = (nextType: ManagerApiKeyType) => {
    if (editingRecord || nextType === selectedType) return
    setSelectedType(nextType)
    const currentAccountScope = form.getFieldValue('accountGroupScope') as string | undefined
    const currentSymbolScope = form.getFieldValue('symbolGroupScope') as string | undefined
    const currentAllowTrade = form.getFieldValue('allowTradeRequest') as boolean | undefined
    if (nextType === 'MANAGER') {
      form.setFieldsValue({
        accountGroupScope: currentAccountScope?.trim() ? currentAccountScope : '*',
        symbolGroupScope: normalizeManagerSymbolGroupScope(currentSymbolScope),
        allowTradeRequest: currentAllowTrade ?? DEFAULT_MANAGER_ALLOW_TRADE_REQUEST
      })
    } else if (currentAccountScope === '*') {
      form.setFieldsValue({
        accountGroupScope: ''
      })
    }
  }

  const handlePermissionToggle = (moduleKey: string, verbs: ApiKeyActionVerb[]) => {
    setActionPermissions((prev) =>
      normalizeActionPermissions({
        ...prev,
        [moduleKey]: verbs
      })
    )
  }

  const handleSelectAllPermissions = (checked: boolean) => {
    if (checked) {
      setActionPermissions(createDefaultActionPermissions())
      return
    }
    const empty: ActionPermissionMatrix = {}
    for (const def of [...READ_WRITE_ACTION_PERMISSIONS, ...READ_ONLY_ACTION_PERMISSIONS]) {
      empty[def.key] = []
    }
    setActionPermissions(empty)
  }

  const handleOk = async (values: ManagerApiKeyFormValues) => {
    const settings = {
      name: values.name.trim(),
      status: values.statusEnabled ? ('ENABLED' as const) : ('DISABLED' as const),
      remark: values.remark?.trim() || '',
      accountGroupScope: values.accountGroupScope?.trim() ?? '',
      allowedAccountIds: isTrading || values.restrictSpecificAccounts ? values.allowedAccountIds?.trim() : '',
      excludedAccountIds: values.excludedAccountIds?.trim(),
      ipWhitelist: parseIpWhitelistInput(values.ipWhitelistText || ''),
      webhookUrl: values.webhookUrl?.trim() || ''
    }
    const payload: ManagerApiKeyPayload = isTrading
      ? {
          ...settings,
          type: 'TRADING',
          defaultAccountGroup: (values.defaultAccountGroup || '').trim(),
          tradeInstructions: values.tradeInstructions ?? [],
          orderTypes: values.orderTypes ?? [],
          allowCreateAccount: Boolean(values.allowCreateAccount)
        }
      : {
          ...settings,
          type: 'MANAGER',
          allowTradeRequest: Boolean(values.allowTradeRequest),
          restrictSpecificAccounts: Boolean(values.restrictSpecificAccounts),
          symbolGroupScope: normalizeManagerSymbolGroupScope(values.symbolGroupScope),
          actionPermissions: normalizeActionPermissions(actionPermissions)
        }

    const validation = validateManagerApiKeyPayload(payload)
    if (!validation.valid) {
      message.error(validation.message || 'API Key 参数校验未通过')
      return
    }
    await onSubmit(payload, editingRecord?.id)
  }

  return (
    <Modal
      open={open}
      width={860}
      title={
        <Space>
          <KeyOutlined />
          <span>
            {editingRecord ? '编辑' : '新增'} API KEY - {typeLabel}
          </span>
          <Tag color={isTrading ? 'purple' : 'blue'}>{typeLabel}</Tag>
        </Space>
      }
      okText={editingRecord ? '保存配置' : '创建并生成密钥'}
      cancelText="取消"
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={form.submit}
      maskClosable={false}
      closable={!submitting}
      cancelButtonProps={{ disabled: submitting }}
      destroyOnClose
    >
      <Form form={form} preserve={false} onFinish={handleOk} layout="vertical" requiredMark="optional">
        <Divider orientation="left" style={{ marginTop: 4 }}>
          基本信息
        </Divider>
        <Row gutter={16}>
          {editingRecord ? (
            <Col span={8}>
              <Form.Item label="ID（不可修改）">
                <Input value={editingRecord.id} disabled />
              </Form.Item>
            </Col>
          ) : null}
          <Col span={editingRecord ? 10 : 14}>
            <Form.Item
              label="名称"
              name="name"
              rules={[
                { required: true, message: '请输入 API Key 名称' },
                { max: API_KEY_NAME_MAX_LENGTH, message: `名称最多 ${API_KEY_NAME_MAX_LENGTH} 字符` }
              ]}
            >
              <Input placeholder="例如：清结算对账服务 / 风控同步" maxLength={API_KEY_NAME_MAX_LENGTH} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item
              label={editingRecord ? '类型（不可修改）' : '类型'}
              tooltip={editingRecord ? '创建后类型不可更改' : '创建时可直接切换 Manager 或 Trading'}
            >
              <Select<ManagerApiKeyType>
                value={activeType}
                disabled={Boolean(editingRecord)}
                options={KEY_TYPE_OPTIONS}
                onChange={handleCreateTypeChange}
              />
            </Form.Item>
          </Col>
          <Col span={editingRecord ? 24 : 4}>
            <Form.Item label="状态" name="statusEnabled" valuePropName="checked" tooltip="禁用后该 API Key 所有调用均返回“权限不足”">
              <Switch checkedChildren="启用" unCheckedChildren="禁用" />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          label="备注"
          name="remark"
          rules={[{ max: API_KEY_REMARK_MAX_LENGTH, message: `备注最多 ${API_KEY_REMARK_MAX_LENGTH} 字符` }]}
        >
          <Input.TextArea rows={2} maxLength={API_KEY_REMARK_MAX_LENGTH} showCount placeholder="可选，说明调用方归属与用途" />
        </Form.Item>

        <Divider orientation="left">数据权限</Divider>
        {isTrading && (
          <Form.Item
            name="defaultAccountGroup"
            label="默认账户组（仅行情）"
            extra="仅提供实时行情和历史报价，支持 Real / Demo / Contest / Prop 及子目录；不授予连接账户、交易或开户权限。"
            rules={[
              { required: true, message: '请选择默认账户组' },
              {
                validator: async (_, value?: string) => {
                  if (value && !flattenLeafNodes(accountGroupTree).some((group) => group.path === value.trim())) {
                    throw new Error('请选择当前账户组列表中的一个具体账户组')
                  }
                }
              }
            ]}
          >
            <WildcardCascader treeData={accountGroupTree} showPreviewButton={false} placeholder="搜索并选择一个账户组" />
          </Form.Item>
        )}
        <Form.Item
          label="交易账户（组）范围"
          name="accountGroupScope"
          rules={[
            { required: !isTrading, message: '请配置交易账户组表达式' },
            {
              validator: async (_, val: string) => {
                if (isTrading && !val?.trim()) return
                const check = validateApiKeyScopeExpression(val || '', '交易账户（组）')
                if (!check.valid) throw new Error(check.message)
              }
            }
          ]}
          extra={
            isTrading
              ? '可连接这些组内的账户。留空仅可连接额外指定的账户，* 表示全部账户组。'
              : '支持通配符 * 与排除规则 !（例如 Real/*, !Real/VIP/*），默认 * 表示全部账户组'
          }
        >
          <WildcardCascader
            treeData={accountGroupTree}
            multiple
            showPreviewButton
            previewModalTitle="浏览生效账户组"
            placeholder="选择或输入通配符表达式，如 Real/*, !Demo/*"
          />
        </Form.Item>

        {!isTrading && (
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="allowTradeRequest" valuePropName="checked">
                <Checkbox>允许执行交易请求</Checkbox>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="restrictSpecificAccounts" valuePropName="checked">
                <Checkbox>仅允许访问指定的账户</Checkbox>
              </Form.Item>
            </Col>
          </Row>
        )}

        <Row gutter={16}>
          {(isTrading || restrictSpecificAccounts) && (
            <Col span={12}>
              <Form.Item
                label={isTrading ? '交易账户（ID）（额外允许，逗号分隔）' : '允许访问的交易账户 ID（逗号分隔）'}
                name="allowedAccountIds"
                rules={[{ required: !isTrading, message: '勾选“仅允许访问指定的账户”后必须填写账户 ID' }]}
              >
                <Input placeholder="例如：100001,100002" />
              </Form.Item>
            </Col>
          )}
          <Col span={isTrading || restrictSpecificAccounts ? 12 : 24}>
            <Form.Item label="排除账户（ID）（可选，逗号分隔）" name="excludedAccountIds" extra="排除规则优先于账户组和允许列表">
              <Input placeholder="例如：100099" />
            </Form.Item>
          </Col>
        </Row>

        {isTrading ? (
          <>
            <Divider orientation="left">Trading 交易能力</Divider>
            <Form.Item label="交易指令" name="tradeInstructions" extra="未选择指令或订单类型时，禁止交易。全选表示不限。">
              <Checkbox.Group options={TRADE_INSTRUCTIONS.map((value) => ({ value, label: formatTradeInstructionLabel(value) }))} />
            </Form.Item>
            <Form.Item label="订单类型" name="orderTypes" extra="支持市价单与挂单类型多选。">
              <Checkbox.Group options={[...ORDER_TYPES]} />
            </Form.Item>
            <Form.Item name="allowCreateAccount" valuePropName="checked">
              <Checkbox>允许在指定的交易账户组下创建交易账户</Checkbox>
            </Form.Item>
          </>
        ) : (
          <>
            <Form.Item
              label="品种组范围（可选）"
              name="symbolGroupScope"
              rules={[
                {
                  validator: async (_, val?: string) => {
                    if (!val?.trim()) return
                    const check = validateApiKeyScopeExpression(val, '品种组')
                    if (!check.valid) throw new Error(check.message)
                  }
                }
              ]}
              extra="可选，留空自动按 *（全部品种组）处理；支持级联多选与通配符（例如 Forex/*, Metals/*）"
            >
              <WildcardCascader
                treeData={symbolGroupTree}
                multiple
                showPreviewButton
                previewModalTitle="浏览生效品种"
                placeholder="默认 *（留空即匹配全部品种），如 Forex/*, Metals/*"
              />
            </Form.Item>

            <Divider orientation="left">
              <Space>
                <span>行为权限</span>
                <Button type="link" size="small" onClick={() => handleSelectAllPermissions(true)}>
                  全选
                </Button>
                <Button type="link" size="small" onClick={() => handleSelectAllPermissions(false)}>
                  清空
                </Button>
              </Space>
            </Divider>

            <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
              读写模块（编辑含新增/修改/删除，勾选编辑自动包含查看）：
            </Text>
            <Row gutter={[12, 8]} style={{ marginBottom: 12 }}>
              {READ_WRITE_ACTION_PERMISSIONS.map((perm) => (
                <Col xs={24} sm={12} md={8} key={perm.key}>
                  <div
                    style={{
                      border: '1px solid #f0f0f0',
                      borderRadius: 6,
                      padding: '6px 10px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <Text>{perm.label}</Text>
                    <Checkbox.Group
                      value={actionPermissions[perm.key] ?? []}
                      onChange={(vals) => handlePermissionToggle(perm.key, vals as ApiKeyActionVerb[])}
                      options={[
                        { label: '查看', value: 'VIEW' },
                        { label: '编辑', value: 'EDIT' }
                      ]}
                    />
                  </div>
                </Col>
              ))}
            </Row>

            <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
              只读模块（仅支持查看）：
            </Text>
            <Row gutter={[12, 8]} style={{ marginBottom: 12 }}>
              {READ_ONLY_ACTION_PERMISSIONS.map((perm) => (
                <Col xs={24} sm={12} md={6} key={perm.key}>
                  <div
                    style={{
                      border: '1px solid #f0f0f0',
                      borderRadius: 6,
                      padding: '6px 10px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <Text>{perm.label}</Text>
                    <Checkbox
                      checked={(actionPermissions[perm.key] ?? []).includes('VIEW')}
                      onChange={(e) => handlePermissionToggle(perm.key, e.target.checked ? ['VIEW'] : [])}
                    >
                      查看
                    </Checkbox>
                  </div>
                </Col>
              ))}
            </Row>
          </>
        )}
        <Divider orientation="left">安全与集成</Divider>
        <Form.Item
          label="IP 白名单（CIDR / 单 IP，每行一个或用逗号分隔）"
          name="ipWhitelistText"
          rules={[
            {
              validator: async (_, val: string) => {
                const check = validateApiKeyIpWhitelist(val || '')
                if (!check.valid) throw new Error(check.message)
              }
            }
          ]}
          extra="示例：192.168.0.1/24 或 203.0.113.10；留空表示不限制来源 IP"
        >
          <Input.TextArea
            rows={3}
            placeholder="192.168.0.1/24&#10;203.0.113.10"
          />
        </Form.Item>

        <Form.Item
          label="Webhooks（可选，POST 回调 URL）"
          name="webhookUrl"
          extra="可选，用于事件回调推送，支持保存后测试连通；须使用公网地址，回调请求携带 HMAC-SHA256 签名。"
          rules={[
            {
              validator: async (_, val: string) => {
                const check = validateApiKeyWebhookUrl(val)
                if (!check.valid) throw new Error(check.message)
              }
            }
          ]}
        >
          <Input placeholder="https://example.com/webhooks/lex" allowClear />
        </Form.Item>

        {editingRecord && (
          <>
            <Divider orientation="left">记录元信息（只读）</Divider>
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="创建时间">{editingRecord.createdAt || '-'}</Descriptions.Item>
              <Descriptions.Item label="创建人">
                {formatCreatorDisplay(editingRecord.createdBy, editingRecord.createdById)}
              </Descriptions.Item>
              <Descriptions.Item label="更新时间">{editingRecord.updatedAt || '-'}</Descriptions.Item>
              <Descriptions.Item label="密钥掩码">
                {editingRecord.maskedKey ? <Text code>{editingRecord.maskedKey}</Text> : '-'}
              </Descriptions.Item>
            </Descriptions>
          </>
        )}
      </Form>
    </Modal>
  )
}

export interface OneTimeSecretModalProps {
  open: boolean
  keyName: string
  secretValue: string | null
  onClose: () => void
}

/**
 * Displays the newly generated / rotated API Key secret ONCE in memory.
 * Secret is never written to localStorage / sessionStorage / cookies and is cleared on close.
 */
export const OneTimeSecretModal: React.FC<OneTimeSecretModalProps> = ({ open, keyName, secretValue, onClose }) => {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (open) {
      setCopied(false)
    }
  }, [open, secretValue])

  const handleCopy = async () => {
    if (!secretValue) return
    try {
      await navigator.clipboard.writeText(secretValue)
      setCopied(true)
      message.success('API KEY 已复制到剪贴板，请妥善保管')
    } catch {
      message.error('剪贴板复制失败，请手动选中复制')
    }
  }

  return (
    <Modal
      open={open}
      title={
        <Space>
          <LockOutlined />
          <span>保存您的 API KEY</span>
        </Space>
      }
      footer={[
        <Button key="copy" type="primary" icon={<CopyOutlined />} onClick={handleCopy}>
          {copied ? '已复制 API KEY' : '复制 API KEY'}
        </Button>,
        <Button key="close" onClick={onClose}>
          我已安全保存，关闭窗口
        </Button>
      ]}
      onCancel={onClose}
      maskClosable={false}
      destroyOnClose
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Alert
          type="warning"
          showIcon
          message="此密钥仅展示一次，关闭后将无法再次查看"
          description="系统不会在浏览器本地存储（localStorage/sessionStorage）缓存明文密钥；如遗失请使用“重置密钥”重新生成。"
        />
        <div>
          <Text type="secondary">名称：</Text>
          <Text strong>{keyName}</Text>
        </div>
        <Input.Password value={secretValue || ''} readOnly autoComplete="new-password" data-lpignore="true" />
      </Space>
    </Modal>
  )
}

export default ManagerApiKeyModal
