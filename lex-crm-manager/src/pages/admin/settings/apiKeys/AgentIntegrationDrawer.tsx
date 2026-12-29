import {
  ApiOutlined,
  CheckCircleOutlined,
  CodeOutlined,
  CopyOutlined,
  LinkOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'
import { Alert, Button, Card, Descriptions, Drawer, Input, message, Segmented, Space, Steps, Tabs, Tag, Typography } from 'antd'
import React, { useEffect, useMemo, useState } from 'react'

import { type AgentWhoamiProbeResult, getAgentOpenApiUrl, probeAgentWhoami } from '@/services/api/settings/apiKeys'

import {
  buildAgentCurlExample,
  buildAgentOpenApiUrls,
  buildAgentPythonExample,
  formatTradeInstructionLabel,
  summarizeGrantedPermissions
} from './model'

const { Paragraph, Text } = Typography

export interface AgentIntegrationDrawerProps {
  open: boolean
  onClose: () => void
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text)
    message.success(`${label}已复制到剪贴板`)
  } catch {
    message.error('剪贴板复制失败，请手动选中复制')
  }
}

export const AgentIntegrationDrawer: React.FC<AgentIntegrationDrawerProps> = ({ open, onClose }) => {
  // Memory-only state: raw API key must NEVER be persisted to localStorage / sessionStorage / cookies.
  const [rawApiKey, setRawApiKey] = useState('')
  const [probing, setProbing] = useState(false)
  const [probeResult, setProbeResult] = useState<AgentWhoamiProbeResult | null>(null)
  const [curlAuthMode, setCurlAuthMode] = useState<'x-api-key' | 'bearer'>('x-api-key')

  useEffect(() => {
    if (!open) {
      setRawApiKey('')
      setProbeResult(null)
      setProbing(false)
    }
  }, [open])

  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : ''
  const openApiUrl = useMemo(() => getAgentOpenApiUrl(origin), [origin])
  const urls = useMemo(() => buildAgentOpenApiUrls(origin), [origin])
  const curlSnippet = useMemo(() => buildAgentCurlExample(origin, curlAuthMode), [origin, curlAuthMode])
  const pythonSnippet = useMemo(() => buildAgentPythonExample(origin), [origin])

  const handleProbe = async () => {
    setProbing(true)
    const result = await probeAgentWhoami(rawApiKey)
    setProbing(false)
    setProbeResult(result)
  }

  const whoamiData = probeResult?.success ? probeResult.data : undefined
  const grantedSummary = useMemo(
    () => (whoamiData?.keyType === 'MANAGER' ? summarizeGrantedPermissions(whoamiData.actionPermissions) : null),
    [whoamiData]
  )

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={780}
      destroyOnClose
      title={
        <Space>
          <ApiOutlined />
          <span>ChatGPT / Agent 接入指南 &amp; 在线测试</span>
          <Tag color="blue">OpenAPI 3.1</Tag>
        </Space>
      }
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card
          size="small"
          title={
            <Space>
              <LinkOutlined />
              <span>OpenAPI 3.1 Schema 地址</span>
            </Space>
          }
          extra={
            <Space size={8}>
              <Button size="small" icon={<CopyOutlined />} onClick={() => copyText(openApiUrl, 'OpenAPI Schema URL')}>
                复制 Schema URL
              </Button>
              <Button size="small" href={openApiUrl} target="_blank" rel="noopener noreferrer">
                打开 JSON
              </Button>
            </Space>
          }
        >
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <div>
              <Text type="secondary">CRM 代理地址（ChatGPT Actions 推荐导入地址）：</Text>
              <div style={{ marginTop: 4 }}>
                <Text code copyable>
                  {openApiUrl}
                </Text>
              </div>
            </div>
            <div>
              <Text type="secondary">Gateway 网关直连路径：</Text>
              <Text code copyable style={{ marginLeft: 8 }}>
                {urls.gatewayPath}
              </Text>
            </div>
            <div>
              <Text type="secondary">身份与权限自检接口：</Text>
              <Text code copyable style={{ marginLeft: 8 }}>
                GET {urls.whoamiUrl}
              </Text>
            </div>
          </Space>
        </Card>

        <Card
          size="small"
          title={
            <Space>
              <ThunderboltOutlined />
              <span>在线测试 API Key</span>
            </Space>
          }
          extra={
            <Tag icon={<LockOutlined />} color="default">
              仅内存态 · 不落盘
            </Tag>
          }
        >
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Alert
              type="info"
              showIcon
              message="安全提示：粘贴的明文 API Key 仅保存在当前抽屉内存状态中，不会写入 localStorage 或 sessionStorage，关闭抽屉即清空；请求直接发送 X-API-Key 至网关，不附带当前管理员登录态。"
            />
            <Space.Compact style={{ width: '100%' }}>
              <Input.Password
                name="lex-agent-probe-token"
                value={rawApiKey}
                onChange={(e) => setRawApiKey(e.target.value)}
                onPressEnter={handleProbe}
                placeholder="粘贴 lex_mk_... 或 lex_tk_... 明文 API Key"
                autoComplete="new-password"
                data-lpignore="true"
                allowClear
              />
              <Button type="primary" loading={probing} onClick={handleProbe}>
                测试连通与权限
              </Button>
            </Space.Compact>

            {probeResult && !probeResult.success && (
              <Alert
                type="error"
                showIcon
                message={`校验失败（HTTP ${probeResult.status ?? probeResult.code ?? 'ERR'} · ${probeResult.latencyMs} ms）`}
                description={probeResult.message || 'API Key 鉴权未通过'}
              />
            )}

            {probeResult && probeResult.success && whoamiData && (
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                <Alert
                  type="success"
                  showIcon
                  icon={<CheckCircleOutlined />}
                  message={`鉴权通过（HTTP ${probeResult.status ?? 200} · ${probeResult.latencyMs} ms）`}
                  description={`已识别 ${whoamiData.keyType === 'MANAGER' ? 'Manager' : 'Trading'} 密钥「${whoamiData.name}」（ID: ${
                    whoamiData.keyId
                  }）`}
                />

                <Descriptions bordered size="small" column={2}>
                  <Descriptions.Item label="名称">{whoamiData.name}</Descriptions.Item>
                  <Descriptions.Item label="Key ID">
                    <Text code>{whoamiData.keyId}</Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="类型">
                    <Tag color={whoamiData.keyType === 'MANAGER' ? 'blue' : 'purple'}>
                      {whoamiData.keyType === 'MANAGER' ? 'Manager' : 'Trading'}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="状态">
                    <Tag color={whoamiData.status === 'ENABLED' ? 'success' : 'default'}>
                      {whoamiData.status === 'ENABLED' ? '启用' : '禁用'}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="租户 ID">{whoamiData.tenantId || '-'}</Descriptions.Item>
                  <Descriptions.Item label="允许交易请求">
                    <Tag color={whoamiData.allowTradeRequest ? 'blue' : 'default'}>
                      {whoamiData.allowTradeRequest ? '允许' : '禁止（仅查询）'}
                    </Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="账户组范围">
                    <Text code>{whoamiData.accountGroupScope || '未指定'}</Text>
                  </Descriptions.Item>
                  <Descriptions.Item label={whoamiData.keyType === 'TRADING' ? '默认行情账户组' : '品种组范围'}>
                    <Text code>
                      {(whoamiData.keyType === 'TRADING' ? whoamiData.defaultAccountGroup : whoamiData.symbolGroupScope) || '*'}
                    </Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="指定账户 ID">
                    {whoamiData.allowedAccountIds && whoamiData.allowedAccountIds.length > 0 ? (
                      <Text code>{whoamiData.allowedAccountIds.join(', ')}</Text>
                    ) : (
                      <Text type="secondary">不限</Text>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="排除账户 ID">
                    {whoamiData.excludedAccountIds && whoamiData.excludedAccountIds.length > 0 ? (
                      <Text code>{whoamiData.excludedAccountIds.join(', ')}</Text>
                    ) : (
                      <Text type="secondary">无</Text>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="IP 白名单">
                    {whoamiData.ipWhitelistConfigured ? <Tag color="geekblue">已启用</Tag> : <Text type="secondary">不限</Text>}
                  </Descriptions.Item>
                  <Descriptions.Item label="Webhook 回调">
                    {whoamiData.webhookConfigured ? <Tag color="cyan">已配置</Tag> : <Text type="secondary">未配置</Text>}
                  </Descriptions.Item>
                </Descriptions>

                {whoamiData.keyType === 'MANAGER' && grantedSummary && (
                  <Card
                    size="small"
                    type="inner"
                    title={
                      <Space>
                        <SafetyCertificateOutlined />
                        <span>已授予行为权限矩阵</span>
                        <Tag color="blue">
                          {grantedSummary.grantedModules}/{grantedSummary.totalModules} 模块
                        </Tag>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          查看 {grantedSummary.viewCount} · 编辑 {grantedSummary.editCount}
                        </Text>
                      </Space>
                    }
                  >
                    {grantedSummary.items.length > 0 ? (
                      <Space size={[6, 8]} wrap>
                        {grantedSummary.items.map((item) => {
                          const canEdit = item.verbs.includes('EDIT')
                          return (
                            <Tag key={item.key} color={canEdit ? 'blue' : 'default'}>
                              {item.label}：{canEdit ? '查看 / 编辑' : '仅查看'}
                            </Tag>
                          )
                        })}
                      </Space>
                    ) : (
                      <Text type="secondary">当前密钥未授予任何业务模块权限（仅可访问 /agent/v1/whoami）。</Text>
                    )}
                  </Card>
                )}

                {whoamiData.keyType === 'TRADING' && (
                  <Card size="small" type="inner" title="Trading 执行能力">
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      <div>
                        <Text type="secondary">允许创建交易账户：</Text>
                        <Tag color={whoamiData.allowCreateAccount ? 'cyan' : 'default'}>
                          {whoamiData.allowCreateAccount ? '允许' : '禁止'}
                        </Tag>
                      </div>
                      <div>
                        <Text type="secondary">交易指令：</Text>
                        {whoamiData.tradeInstructions && whoamiData.tradeInstructions.length > 0 ? (
                          <Space size={[4, 4]} wrap style={{ marginTop: 4 }}>
                            {whoamiData.tradeInstructions.map((inst) => (
                              <Tag key={inst} color="blue">
                                {formatTradeInstructionLabel(inst)}
                              </Tag>
                            ))}
                          </Space>
                        ) : (
                          <Text type="secondary">未配置（禁止下单）</Text>
                        )}
                      </div>
                      <div>
                        <Text type="secondary">订单类型：</Text>
                        {whoamiData.orderTypes && whoamiData.orderTypes.length > 0 ? (
                          <Space size={[4, 4]} wrap style={{ marginTop: 4 }}>
                            {whoamiData.orderTypes.map((orderType) => (
                              <Tag key={orderType} color="geekblue">
                                {orderType}
                              </Tag>
                            ))}
                          </Space>
                        ) : (
                          <Text type="secondary">未配置（禁止下单）</Text>
                        )}
                      </div>
                    </Space>
                  </Card>
                )}
              </Space>
            )}
          </Space>
        </Card>

        <Card
          size="small"
          title={
            <Space>
              <CodeOutlined />
              <span>接入配置与代码示例</span>
            </Space>
          }
        >
          <Tabs
            items={[
              {
                key: 'chatgpt',
                label: 'ChatGPT Custom GPT Actions',
                children: (
                  <Steps
                    direction="vertical"
                    size="small"
                    current={4}
                    items={[
                      {
                        title: '1. 创建最小权限 API Key',
                        description:
                          '在本页点击「添加 API Key」创建密钥并保存一次性明文（lex_mk_* 或 lex_tk_*）。如仅用于只读分析，建议取消勾选“允许执行交易请求”并只保留所需模块的“查看”权限。'
                      },
                      {
                        title: '2. 导入 OpenAPI 3.1 Schema',
                        description: (
                          <Space direction="vertical" size={4}>
                            <Text>
                              打开 ChatGPT → <Text strong>Explore GPTs → Create → Configure → Actions → Create new action</Text>
                              ，点击 <Text strong>Import from URL</Text> 并填入：
                            </Text>
                            <Text code copyable>
                              {openApiUrl}
                            </Text>
                          </Space>
                        )
                      },
                      {
                        title: '3. 配置 Authentication（二选一）',
                        description: (
                          <Space direction="vertical" size={4}>
                            <Text>
                              • 方式 A（推荐）：Authentication Type 选择 <Text code>API Key</Text>，Auth Type 选择 <Text code>Bearer</Text>
                              ，粘贴密钥。
                            </Text>
                            <Text>
                              • 方式 B：Authentication Type 选择 <Text code>API Key</Text>，Auth Type 选择 <Text code>Custom</Text>，Custom
                              Header Name 填写 <Text code>X-API-Key</Text>，粘贴密钥。
                            </Text>
                          </Space>
                        )
                      },
                      {
                        title: '4. 验证与风控确认',
                        description:
                          '点击 whoami 接口的 Test 按钮确认返回 HTTP 200 及预期权限矩阵；对于下单、平仓等写操作，建议在 ChatGPT Action 设置中保持人工确认（Always ask）开启。'
                      }
                    ]}
                  />
                )
              },
              {
                key: 'curl',
                label: 'curl 示例',
                children: (
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <Segmented<'x-api-key' | 'bearer'>
                        size="small"
                        value={curlAuthMode}
                        onChange={(val) => setCurlAuthMode(val)}
                        options={[
                          { label: 'Header: X-API-Key', value: 'x-api-key' },
                          { label: 'Authorization: Bearer', value: 'bearer' }
                        ]}
                      />
                      <Button size="small" icon={<CopyOutlined />} onClick={() => copyText(curlSnippet, 'curl 命令')}>
                        复制命令
                      </Button>
                    </div>
                    <Paragraph style={{ marginBottom: 0 }}>
                      <pre
                        style={{
                          margin: 0,
                          padding: 12,
                          borderRadius: 6,
                          background: '#141414',
                          color: '#f5f5f5',
                          overflowX: 'auto',
                          fontSize: 12
                        }}
                      >
                        {curlSnippet}
                      </pre>
                    </Paragraph>
                  </Space>
                )
              },
              {
                key: 'python',
                label: 'Python Agent 示例',
                children: (
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text type="secondary">请通过环境变量 LEX_API_KEY 注入密钥，切勿硬编码进源码仓库。</Text>
                      <Button size="small" icon={<CopyOutlined />} onClick={() => copyText(pythonSnippet, 'Python 示例')}>
                        复制代码
                      </Button>
                    </div>
                    <Paragraph style={{ marginBottom: 0 }}>
                      <pre
                        style={{
                          margin: 0,
                          padding: 12,
                          borderRadius: 6,
                          background: '#141414',
                          color: '#f5f5f5',
                          overflowX: 'auto',
                          fontSize: 12
                        }}
                      >
                        {pythonSnippet}
                      </pre>
                    </Paragraph>
                  </Space>
                )
              }
            ]}
          />
        </Card>
      </Space>
    </Drawer>
  )
}

export default AgentIntegrationDrawer
