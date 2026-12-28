import {
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  GlobalOutlined,
  InfoCircleOutlined,
  LinkOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import {
  Alert,
  Button,
  Checkbox,
  Col,
  Divider,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Popover,
  Radio,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useCallback, useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import {
  type AccountEnvironment,
  type CompanyUrlsConfig,
  type CurrencyDefaultGroup,
  getNativeAccountTypeList,
  getOpenAccountMetaConfig,
  getOpeningGroups,
  type InitialFundOption,
  type MultiLangText,
  type NativeAccountTypeConfig,
  type OpenAccountAgreementItem,
  type OpenAccountMetaConfig,
  type OpeningGroupOption,
  removeNativeAccountType,
  saveNativeAccountType,
  saveOpenAccountMetaConfig
} from '@/services/api/tradeCore/openAccountSetting'

import {
  COMPANY_URL_FIELDS,
  DEFAULT_OPEN_ACCOUNT_META,
  filterOfficialEditionServers,
  getOccupiedGroupIds,
  reconcileCurrencyDefaults,
  resolveCustomerServiceUrl,
  resolveOpenAccountEntry,
  SUPPORTED_OPEN_ACCOUNT_LANGUAGES,
  validateAgreements,
  validateEnglishNameRequired
} from './model'

const { Text, Paragraph } = Typography

const DEFAULT_INITIAL_FUND_PRESETS = ['1000', '5000', '10000', '50000', '100000']
const DEFAULT_LEVERAGE_OPTIONS = ['50', '100', '200', '400', '500', '1000', '2000']

export default function OpenAccountSettingPage() {
  const [loading, setLoading] = useState(false)
  const [backendNotice, setBackendNotice] = useState<string | null>(null)

  const [meta, setMeta] = useState<OpenAccountMetaConfig>(DEFAULT_OPEN_ACCOUNT_META)
  const [configs, setConfigs] = useState<NativeAccountTypeConfig[]>([])
  const [openingGroups, setOpeningGroups] = useState<OpeningGroupOption[]>([])

  // Filters
  const [envFilter, setEnvFilter] = useState<AccountEnvironment | 'ALL'>('ALL')
  const [islamicFilter, setIslamicFilter] = useState<'ALL' | 'YES' | 'NO'>('ALL')
  const [keyword, setKeyword] = useState('')

  // Modals
  const [declarationModalOpen, setDeclarationModalOpen] = useState(false)
  const [declarationDraft, setDeclarationDraft] = useState<MultiLangText[]>([])

  const [agreementModalOpen, setAgreementModalOpen] = useState(false)
  const [agreementDraft, setAgreementDraft] = useState<OpenAccountAgreementItem[]>([])

  const [urlsModalOpen, setUrlsModalOpen] = useState(false)
  const [urlsDraft, setUrlsDraft] = useState<CompanyUrlsConfig>(DEFAULT_OPEN_ACCOUNT_META.companyUrls)
  const [filterOfficialDraft, setFilterOfficialDraft] = useState(true)

  const [typeModalOpen, setTypeModalOpen] = useState(false)
  const [editingConfig, setEditingConfig] = useState<NativeAccountTypeConfig | null>(null)
  const [saving, setSaving] = useState(false)

  // Account type modal controlled state
  const [formEnv, setFormEnv] = useState<AccountEnvironment>('REAL')
  const [formIslamic, setFormIslamic] = useState(false)
  const [formNames, setFormNames] = useState<MultiLangText[]>([{ language: 'en-US', content: '' }])
  const [formGroupIds, setFormGroupIds] = useState<string[]>([])
  const [formCurrencyDefaults, setFormCurrencyDefaults] = useState<CurrencyDefaultGroup[]>([])
  const [formLeverages, setFormLeverages] = useState<string[]>(['100', '200', '500'])
  const [formDefaultLeverage, setFormDefaultLeverage] = useState<string>('100')
  const [formInitialFunds, setFormInitialFunds] = useState<InitialFundOption[]>([])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [groupsRes, metaRes, typesRes] = await Promise.all([getOpeningGroups(), getOpenAccountMetaConfig(), getNativeAccountTypeList()])

      if (groupsRes.success && Array.isArray(groupsRes.data)) {
        setOpeningGroups(groupsRes.data)
      }

      const missingEndpoints: string[] = []
      if (metaRes.success && metaRes.data) {
        setMeta({
          ...DEFAULT_OPEN_ACCOUNT_META,
          ...metaRes.data,
          companyUrls: {
            ...DEFAULT_OPEN_ACCOUNT_META.companyUrls,
            ...(metaRes.data.companyUrls || {})
          }
        })
      } else {
        missingEndpoints.push('/api/trade-core/coreApi/openAccountSetting/detail')
      }

      if (typesRes.success && Array.isArray(typesRes.data)) {
        setConfigs(typesRes.data)
      } else {
        missingEndpoints.push('/api/trade-core/coreApi/openAccountSetting/accountTypes')
      }

      if (missingEndpoints.length > 0) {
        setBackendNotice(
          `开户设置后端接口暂未部署或返回异常（${missingEndpoints.join(
            ', '
          )}）。已通过 GET coreApi/account/openingGroups 读取真实可开户组 ${
            groupsRes.data?.length || 0
          } 个；保存/删除操作将严格校验服务端返回结果。`
        )
      } else {
        setBackendNotice(null)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const effectiveGroups = useMemo(
    () => filterOfficialEditionServers(openingGroups, meta.filterOfficialServerInList),
    [openingGroups, meta.filterOfficialServerInList]
  )

  const realResolution = useMemo(() => resolveOpenAccountEntry('REAL', meta.companyUrls, configs), [meta.companyUrls, configs])

  const demoResolution = useMemo(() => resolveOpenAccountEntry('DEMO', meta.companyUrls, configs), [meta.companyUrls, configs])

  const csPreview = useMemo(
    () =>
      resolveCustomerServiceUrl(meta.companyUrls.customerServiceUrl, {
        language: 'zh-CN',
        darkMode: false,
        platformApp: 'ct4'
      }),
    [meta.companyUrls.customerServiceUrl]
  )

  const filteredConfigs = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return configs.filter((item) => {
      if (envFilter !== 'ALL' && item.environment !== envFilter) return false
      if (islamicFilter === 'YES' && !item.islamic) return false
      if (islamicFilter === 'NO' && item.islamic) return false
      if (kw) {
        const matchId = item.id.toLowerCase().includes(kw)
        const matchName = item.accountTypeNames.some((n) => n.content.toLowerCase().includes(kw))
        const matchGroup = item.groupCodes.some((g) => g.toLowerCase().includes(kw))
        if (!matchId && !matchName && !matchGroup) return false
      }
      return true
    })
  }, [configs, envFilter, islamicFilter, keyword])

  const openDeclarationEditor = () => {
    setDeclarationDraft(
      meta.declarations.length > 0
        ? meta.declarations.map((d) => ({ ...d }))
        : SUPPORTED_OPEN_ACCOUNT_LANGUAGES.slice(0, 2).map((l) => ({ language: l.code, content: '' }))
    )
    setDeclarationModalOpen(true)
  }

  const handleSaveDeclaration = async () => {
    setSaving(true)
    try {
      const res = await saveOpenAccountMetaConfig({ declarations: declarationDraft })
      if (!res?.success) {
        message.error(res?.msg || '保存开户声明失败：后端接口未响应成功')
        return
      }
      setMeta((prev) => ({ ...prev, declarations: declarationDraft }))
      setDeclarationModalOpen(false)
      message.success('开户声明已保存')
    } finally {
      setSaving(false)
    }
  }

  const openAgreementEditor = () => {
    const seeded =
      meta.agreements.length > 0
        ? meta.agreements.map((a) => ({ ...a }))
        : [{ id: 'agreement-en', language: 'en-US', title: '', url: '', required: true }]
    setAgreementDraft(seeded)
    setAgreementModalOpen(true)
  }

  const handleSaveAgreements = async () => {
    const check = validateAgreements(agreementDraft)
    if (!check.valid) {
      message.error(check.message || '协议及条款校验不通过')
      return
    }
    setSaving(true)
    try {
      const res = await saveOpenAccountMetaConfig({ agreements: agreementDraft })
      if (!res?.success) {
        message.error(res?.msg || '保存协议及条款失败：后端接口未响应成功')
        return
      }
      setMeta((prev) => ({ ...prev, agreements: agreementDraft }))
      setAgreementModalOpen(false)
      message.success('协议及条款已保存')
    } finally {
      setSaving(false)
    }
  }

  const openUrlsEditor = () => {
    setUrlsDraft({ ...meta.companyUrls })
    setFilterOfficialDraft(meta.filterOfficialServerInList)
    setUrlsModalOpen(true)
  }

  const handleSaveUrls = async () => {
    setSaving(true)
    try {
      const res = await saveOpenAccountMetaConfig({
        companyUrls: urlsDraft,
        filterOfficialServerInList: filterOfficialDraft
      })
      if (!res?.success) {
        message.error(res?.msg || '保存公司链接失败：后端接口未响应成功')
        return
      }
      setMeta((prev) => ({
        ...prev,
        companyUrls: { ...urlsDraft },
        filterOfficialServerInList: filterOfficialDraft
      }))
      setUrlsModalOpen(false)
      message.success('公司链接配置已保存')
    } finally {
      setSaving(false)
    }
  }

  const openAccountTypeModal = (record?: NativeAccountTypeConfig) => {
    if (record) {
      setEditingConfig(record)
      setFormEnv(record.environment)
      setFormIslamic(record.islamic)
      setFormNames(
        record.accountTypeNames.length > 0 ? record.accountTypeNames.map((n) => ({ ...n })) : [{ language: 'en-US', content: '' }]
      )
      setFormGroupIds([...record.groupIds])
      setFormCurrencyDefaults(record.defaultOpeningGroups.map((d) => ({ ...d })))
      setFormLeverages([...record.leverages])
      setFormDefaultLeverage(record.defaultLeverage || record.leverages[0] || '100')
      setFormInitialFunds(record.initialFunds.map((f) => ({ ...f, amounts: [...f.amounts] })))
    } else {
      setEditingConfig(null)
      setFormEnv('REAL')
      setFormIslamic(false)
      setFormNames([
        { language: 'en-US', content: '' },
        { language: 'zh-CN', content: '' }
      ])
      setFormGroupIds([])
      setFormCurrencyDefaults([])
      setFormLeverages(['100', '200', '500'])
      setFormDefaultLeverage('100')
      setFormInitialFunds([])
    }
    setTypeModalOpen(true)
  }

  const occupiedGroupIds = useMemo(() => getOccupiedGroupIds(configs, editingConfig?.id), [configs, editingConfig])

  const envAvailableGroups = useMemo(() => {
    return effectiveGroups.filter((g) => (formEnv === 'DEMO' ? g.isSimulate : !g.isSimulate))
  }, [effectiveGroups, formEnv])

  const selectedGroupObjects = useMemo(() => {
    const idSet = new Set(formGroupIds)
    return envAvailableGroups.filter((g) => idSet.has(g.id))
  }, [envAvailableGroups, formGroupIds])

  const handleGroupSelectionChange = (nextIds: string[]) => {
    setFormGroupIds(nextIds)
    const idSet = new Set(nextIds)
    const chosen = envAvailableGroups.filter((g) => idSet.has(g.id))
    setFormCurrencyDefaults((prev) => reconcileCurrencyDefaults(chosen, prev))

    if (formEnv === 'DEMO') {
      const currencies = Array.from(new Set(chosen.map((g) => g.currency)))
      setFormInitialFunds((prev) =>
        currencies.map((currency) => {
          const existing = prev.find((f) => f.currency === currency)
          return (
            existing || {
              currency,
              amounts: [...DEFAULT_INITIAL_FUND_PRESETS],
              defaultAmount: chosen.find((g) => g.currency === currency)?.defaultDeposit || '10000'
            }
          )
        })
      )
    }
  }

  const handleSaveAccountType = async () => {
    const nameCheck = validateEnglishNameRequired(formNames)
    if (!nameCheck.valid) {
      message.error(nameCheck.message || '账户类型名称校验失败')
      return
    }
    if (formGroupIds.length === 0) {
      message.error('请至少选择一个账户组')
      return
    }
    if (formLeverages.length === 0) {
      message.error('请至少选择一个杠杆倍数')
      return
    }

    const groupCodes = selectedGroupObjects.map((g) => g.groupCode)
    setSaving(true)
    try {
      const res = await saveNativeAccountType({
        id: editingConfig?.id,
        environment: formEnv,
        islamic: formIslamic,
        accountTypeNames: formNames.filter((n) => n.language === 'en-US' || n.content.trim().length > 0),
        groupIds: formGroupIds,
        groupCodes: groupCodes.length > 0 ? groupCodes : formGroupIds,
        defaultOpeningGroups: formCurrencyDefaults,
        leverages: formLeverages,
        defaultLeverage: formDefaultLeverage || formLeverages[0],
        initialFunds: formEnv === 'DEMO' ? formInitialFunds : []
      })
      if (!res?.success) {
        message.error(res?.msg || '保存原生开户配置失败：后端接口未响应成功')
        return
      }
      message.success(editingConfig ? '原生开户配置已更新' : '原生开户配置已新增')
      setTypeModalOpen(false)
      await loadAll()
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteAccountType = async (id: string) => {
    const res = await removeNativeAccountType(id)
    if (!res?.success) {
      message.error(res?.msg || '删除开户配置失败：后端接口未响应成功')
      return
    }
    message.success('已删除开户配置')
    await loadAll()
  }

  const columns: ColumnsType<NativeAccountTypeConfig> = [
    {
      title: '环境',
      dataIndex: 'environment',
      width: 100,
      render: (env: AccountEnvironment) => <Tag color={env === 'REAL' ? 'blue' : 'gold'}>{env === 'REAL' ? 'Real' : 'Demo'}</Tag>
    },
    {
      title: '账户类型',
      dataIndex: 'accountTypeNames',
      width: 220,
      render: (names: MultiLangText[], record) => {
        const en = names.find((n) => n.language === 'en-US')?.content || '-'
        const zh = names.find((n) => n.language === 'zh-CN')?.content
        return (
          <Space direction="vertical" size={0}>
            <Text strong>{en}</Text>
            {zh && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {zh}
              </Text>
            )}
            <Text type="secondary" style={{ fontSize: 11 }}>
              ID: {record.id}
            </Text>
          </Space>
        )
      }
    },
    {
      title: '伊斯兰账户',
      dataIndex: 'islamic',
      width: 110,
      render: (val: boolean) => <Tag color={val ? 'green' : 'default'}>{val ? '是' : '否'}</Tag>
    },
    {
      title: '账户组',
      dataIndex: 'groupCodes',
      width: 260,
      render: (codes: string[]) => {
        if (!codes || codes.length === 0) return '-'
        const visible = codes.slice(0, 2)
        const rest = codes.slice(2)
        return (
          <Space wrap size={4}>
            {visible.map((c) => (
              <Tag key={c}>{c}</Tag>
            ))}
            {rest.length > 0 && (
              <Popover
                title={`全部账户组 (${codes.length})`}
                content={
                  <Space direction="vertical" size={2}>
                    {codes.map((c) => (
                      <Text key={c}>{c}</Text>
                    ))}
                  </Space>
                }
              >
                <Tag color="processing" style={{ cursor: 'pointer' }}>
                  更多 (+{rest.length})
                </Tag>
              </Popover>
            )}
          </Space>
        )
      }
    },
    {
      title: '默认开户组',
      dataIndex: 'defaultOpeningGroups',
      width: 220,
      render: (defaults: CurrencyDefaultGroup[]) =>
        defaults?.length ? (
          <Space wrap size={4}>
            {defaults.map((d) => (
              <Tag key={`${d.currency}-${d.groupId}`} color="cyan">
                {d.currency}: {d.groupCode}
              </Tag>
            ))}
          </Space>
        ) : (
          '-'
        )
    },
    {
      title: '杠杆',
      dataIndex: 'leverages',
      width: 180,
      render: (leverages: string[], record) =>
        leverages?.length ? (
          <Space wrap size={4}>
            {leverages.map((lv) => (
              <Tag key={lv} color={lv === record.defaultLeverage ? 'blue' : 'default'}>
                1:{lv}
              </Tag>
            ))}
          </Space>
        ) : (
          '-'
        )
    },
    {
      title: '操作',
      key: 'action',
      width: 140,
      fixed: 'right',
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openAccountTypeModal(record)}>
            编辑
          </Button>
          <Popconfirm
            title="确认删除该开户配置？"
            description="删除后客户端将不再展示该原生账户类型。"
            onConfirm={() => handleDeleteAccountType(record.id)}
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  const modeBadge = (mode: ReturnType<typeof resolveOpenAccountEntry>['mode']) => {
    if (mode === 'EMBEDDED_H5_URL') return <Tag color="blue">内嵌 H5 链接优先</Tag>
    if (mode === 'NATIVE_CONFIG') return <Tag color="green">原生开户配置</Tag>
    return <Tag color="default">隐藏按钮（仅观摩）</Tag>
  }

  return (
    <PageContainer pageTitle="开户设置" subTitle="配置客户端开户声明、协议条款、公司外链与原生 Demo/Real 账户类型">
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {backendNotice && <Alert type="warning" showIcon message="后端 Wave-3 接口状态提示" description={backendNotice} />}

        <Alert
          type="info"
          showIcon
          icon={<InfoCircleOutlined />}
          message="20260616 客户端开户优先级规则（URL 优先于原生配置）"
          description={
            <Space direction="vertical" size={4} style={{ width: '100%' }}>
              <Text>
                优先读取公司链接中的 <Text code>Real/Demo 开户 URL</Text>（客户端内嵌 H5）；URL
                为空时才回退至下方原生开户配置；两者皆空则隐藏开真实/模拟按钮（仅保留观摩入口）。
              </Text>
              <Space wrap size={16}>
                <span>
                  Real 当前生效：{modeBadge(realResolution.mode)}
                  {realResolution.targetUrl ? ` (${realResolution.targetUrl})` : ''}
                </span>
                <span>
                  Demo 当前生效：{modeBadge(demoResolution.mode)}
                  {demoResolution.targetUrl ? ` (${demoResolution.targetUrl})` : ''}
                </span>
                <span>
                  官方版服务器过滤：
                  <Tag color={meta.filterOfficialServerInList ? 'blue' : 'default'}>
                    {meta.filterOfficialServerInList ? '已过滤官方版服务器' : '未过滤'}
                  </Tag>
                </span>
              </Space>
            </Space>
          }
        />

        <Row gutter={16}>
          <Col xs={24} md={8}>
            <ProCard
              bordered
              title={
                <Space>
                  <FileTextOutlined />
                  <span>开户声明</span>
                </Space>
              }
              extra={
                <Button type="link" icon={<EditOutlined />} onClick={openDeclarationEditor}>
                  编辑
                </Button>
              }
            >
              <Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 4 }}>
                {meta.declarations.find((d) => d.language === 'en-US')?.content || '暂未配置开户声明（支持多语言纯文本）'}
              </Paragraph>
              <Text type="secondary" style={{ fontSize: 12 }}>
                已配置语言：{meta.declarations.filter((d) => d.content.trim()).length} 项
              </Text>
            </ProCard>
          </Col>

          <Col xs={24} md={8}>
            <ProCard
              bordered
              title={
                <Space>
                  <SafetyCertificateOutlined />
                  <span>协议及条款</span>
                </Space>
              }
              extra={
                <Button type="link" icon={<EditOutlined />} onClick={openAgreementEditor}>
                  编辑
                </Button>
              }
            >
              <Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 4 }}>
                {meta.agreements[0]?.title
                  ? `${meta.agreements[0].title} (${meta.agreements[0].url})`
                  : '暂未配置协议及条款（English 必填且首位不可删除）'}
              </Paragraph>
              <Text type="secondary" style={{ fontSize: 12 }}>
                已配置条款：{meta.agreements.filter((a) => a.title.trim() && a.url.trim()).length} 条
              </Text>
            </ProCard>
          </Col>

          <Col xs={24} md={8}>
            <ProCard
              bordered
              title={
                <Space>
                  <LinkOutlined />
                  <span>公司链接（10 项 URL）</span>
                </Space>
              }
              extra={
                <Button type="link" icon={<EditOutlined />} onClick={openUrlsEditor}>
                  编辑
                </Button>
              }
            >
              <Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 4 }}>
                已配置 {Object.values(meta.companyUrls).filter((v) => v && v.trim()).length} / 10 个公司 URL
              </Paragraph>
              <Text type="secondary" style={{ fontSize: 12 }}>
                CS 集成参数：{csPreview.isCt4Integrated ? '已识别 ?platform=ct4（自动透传语言/主题/APP）' : '直开外部 URL'}
              </Text>
            </ProCard>
          </Col>
        </Row>

        <ProCard
          bordered
          title="原生开户页面配置"
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={loadAll} loading={loading}>
                刷新
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openAccountTypeModal()}>
                新增账户类型
              </Button>
            </Space>
          }
        >
          <Space wrap style={{ marginBottom: 16 }}>
            <Select
              value={envFilter}
              onChange={(v) => setEnvFilter(v)}
              style={{ width: 140 }}
              options={[
                { label: '全部环境', value: 'ALL' },
                { label: 'Real', value: 'REAL' },
                { label: 'Demo', value: 'DEMO' }
              ]}
            />
            <Select
              value={islamicFilter}
              onChange={(v) => setIslamicFilter(v)}
              style={{ width: 150 }}
              options={[
                { label: '伊斯兰账户：全部', value: 'ALL' },
                { label: '伊斯兰账户：是', value: 'YES' },
                { label: '伊斯兰账户：否', value: 'NO' }
              ]}
            />
            <Input.Search
              allowClear
              placeholder="搜索账户类型名称 / ID / 账户组"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ width: 260 }}
            />
            <Button
              onClick={() => {
                setEnvFilter('ALL')
                setIslamicFilter('ALL')
                setKeyword('')
              }}
            >
              重置
            </Button>
          </Space>

          <Table<NativeAccountTypeConfig>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={filteredConfigs}
            scroll={{ x: 1100 }}
            pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 条配置` }}
          />
        </ProCard>
      </Space>

      {/* 开户声明 Modal */}
      <Modal
        title="编辑开户声明（多语言纯文本）"
        open={declarationModalOpen}
        onCancel={() => setDeclarationModalOpen(false)}
        onOk={handleSaveDeclaration}
        confirmLoading={saving}
        width={680}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          {declarationDraft.map((item, idx) => (
            <div key={item.language}>
              <Space style={{ marginBottom: 4, width: '100%', justifyContent: 'space-between' }}>
                <Text strong>
                  <GlobalOutlined /> {item.language}
                </Text>
                {item.language !== 'en-US' && (
                  <Button type="link" size="small" danger onClick={() => setDeclarationDraft((prev) => prev.filter((_, i) => i !== idx))}>
                    移除
                  </Button>
                )}
              </Space>
              <Input.TextArea
                rows={3}
                value={item.content}
                placeholder={`请输入 ${item.language} 开户声明纯文本`}
                onChange={(e) => {
                  const val = e.target.value
                  setDeclarationDraft((prev) => prev.map((row, i) => (i === idx ? { ...row, content: val } : row)))
                }}
              />
            </div>
          ))}
          <Select
            placeholder="+ 添加其他语言声明"
            style={{ width: 220 }}
            value={null as unknown as string}
            options={SUPPORTED_OPEN_ACCOUNT_LANGUAGES.filter((l) => !declarationDraft.some((d) => d.language === l.code)).map((l) => ({
              label: l.label,
              value: l.code
            }))}
            onChange={(lang) => {
              if (lang) setDeclarationDraft((prev) => [...prev, { language: lang, content: '' }])
            }}
          />
        </Space>
      </Modal>

      {/* 协议及条款 Modal */}
      <Modal
        title="编辑协议及条款（English 必填且首位不可删）"
        open={agreementModalOpen}
        onCancel={() => setAgreementModalOpen(false)}
        onOk={handleSaveAgreements}
        confirmLoading={saving}
        width={760}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          {agreementDraft.map((item, idx) => {
            const isFirstEnglish = idx === 0
            return (
              <Row key={item.id} gutter={8} align="middle">
                <Col span={5}>
                  <Select
                    disabled={isFirstEnglish}
                    value={item.language}
                    style={{ width: '100%' }}
                    options={SUPPORTED_OPEN_ACCOUNT_LANGUAGES.map((l) => ({ label: l.code, value: l.code }))}
                    onChange={(val) => setAgreementDraft((prev) => prev.map((row, i) => (i === idx ? { ...row, language: val } : row)))}
                  />
                </Col>
                <Col span={7}>
                  <Input
                    value={item.title}
                    placeholder={isFirstEnglish ? 'English 协议标题（必填）' : '协议标题'}
                    onChange={(e) => {
                      const val = e.target.value
                      setAgreementDraft((prev) => prev.map((row, i) => (i === idx ? { ...row, title: val } : row)))
                    }}
                  />
                </Col>
                <Col span={10}>
                  <Input
                    value={item.url}
                    placeholder={isFirstEnglish ? 'https://...（必填）' : 'https://...'}
                    onChange={(e) => {
                      const val = e.target.value
                      setAgreementDraft((prev) => prev.map((row, i) => (i === idx ? { ...row, url: val } : row)))
                    }}
                  />
                </Col>
                <Col span={2}>
                  {!isFirstEnglish ? (
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => setAgreementDraft((prev) => prev.filter((_, i) => i !== idx))}
                    />
                  ) : (
                    <Tag color="blue">必选</Tag>
                  )}
                </Col>
              </Row>
            )
          })}
          <Button
            type="dashed"
            icon={<PlusOutlined />}
            onClick={() => setAgreementDraft((prev) => [...prev, { id: `agreement-${Date.now()}`, language: 'zh-CN', title: '', url: '' }])}
          >
            新增多语言条款
          </Button>
        </Space>
      </Modal>

      {/* 公司链接 10 URLs Modal */}
      <Modal
        title="公司链接配置（10 项 URL）"
        open={urlsModalOpen}
        onCancel={() => setUrlsModalOpen(false)}
        onOk={handleSaveUrls}
        confirmLoading={saving}
        width={720}
      >
        <Form layout="vertical">
          <Row gutter={16}>
            {COMPANY_URL_FIELDS.map((field) => (
              <Col span={field.key === 'customerServiceUrl' ? 24 : 12} key={field.key}>
                <Form.Item
                  label={
                    <Space size={4}>
                      <span>{field.label}</span>
                      {field.hint && (
                        <Tooltip title={field.hint}>
                          <InfoCircleOutlined style={{ color: '#1677ff' }} />
                        </Tooltip>
                      )}
                    </Space>
                  }
                  extra={field.hint}
                >
                  <Input
                    value={urlsDraft[field.key]}
                    placeholder={field.placeholder}
                    onChange={(e) => setUrlsDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  />
                </Form.Item>
              </Col>
            ))}
          </Row>
          <Divider style={{ margin: '8px 0 12px' }} />
          <Space>
            <Switch checked={filterOfficialDraft} onChange={setFilterOfficialDraft} />
            <Text>官方版服务器列表中自动过滤官方版服务器（同时保留官方版真实开户入口配置）</Text>
          </Space>
        </Form>
      </Modal>

      {/* 新增/编辑原生账户类型 Modal */}
      <Modal
        title={editingConfig ? '编辑原生开户账户类型' : '新增原生开户账户类型'}
        open={typeModalOpen}
        onCancel={() => setTypeModalOpen(false)}
        onOk={handleSaveAccountType}
        confirmLoading={saving}
        width={780}
      >
        <Form layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="环境" required>
                <Radio.Group
                  value={formEnv}
                  onChange={(e) => {
                    const nextEnv = e.target.value as AccountEnvironment
                    setFormEnv(nextEnv)
                    setFormGroupIds([])
                    setFormCurrencyDefaults([])
                    setFormInitialFunds([])
                  }}
                >
                  <Radio.Button value="REAL">Real（真实）</Radio.Button>
                  <Radio.Button value="DEMO">Demo（模拟）</Radio.Button>
                </Radio.Group>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="伊斯兰账户（免息）">
                <Checkbox checked={formIslamic} onChange={(e) => setFormIslamic(e.target.checked)}>
                  启用伊斯兰账户标识
                </Checkbox>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label="账户类型名称（多语言，English 必填）" required>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              {formNames.map((item, idx) => (
                <Row gutter={8} key={`${item.language}-${idx}`}>
                  <Col span={6}>
                    <Select
                      disabled={item.language === 'en-US'}
                      value={item.language}
                      style={{ width: '100%' }}
                      options={SUPPORTED_OPEN_ACCOUNT_LANGUAGES.map((l) => ({ label: l.code, value: l.code }))}
                      onChange={(lang) => setFormNames((prev) => prev.map((r, i) => (i === idx ? { ...r, language: lang } : r)))}
                    />
                  </Col>
                  <Col span={16}>
                    <Input
                      value={item.content}
                      placeholder={item.language === 'en-US' ? 'Standard Account（English 必填）' : '标准账户'}
                      onChange={(e) => {
                        const val = e.target.value
                        setFormNames((prev) => prev.map((r, i) => (i === idx ? { ...r, content: val } : r)))
                      }}
                    />
                  </Col>
                  <Col span={2}>
                    {item.language !== 'en-US' && (
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={() => setFormNames((prev) => prev.filter((_, i) => i !== idx))}
                      />
                    )}
                  </Col>
                </Row>
              ))}
              <Button
                type="dashed"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => setFormNames((prev) => [...prev, { language: 'zh-TW', content: '' }])}
              >
                添加语言
              </Button>
            </Space>
          </Form.Item>

          <Form.Item
            label="账户组（多选；已被其他配置占用或已禁用的组灰显不可选）"
            required
            extra={`来自 GET coreApi/account/openingGroups，当前 ${formEnv} 环境可用 ${envAvailableGroups.length} 个组`}
          >
            <Select
              mode="multiple"
              value={formGroupIds}
              onChange={handleGroupSelectionChange}
              placeholder="选择开户可用账户组"
              options={envAvailableGroups.map((g) => {
                const isOccupied = occupiedGroupIds.has(g.id)
                const disabled = !g.enabled || isOccupied
                return {
                  value: g.id,
                  disabled,
                  label: `${g.groupCode} (${g.currency})${!g.enabled ? ' [已禁用]' : isOccupied ? ' [已占用]' : ''}`
                }
              })}
            />
          </Form.Item>

          {formCurrencyDefaults.length > 0 && (
            <Form.Item label="默认开户组（按所选币种逐一单选）" required>
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {formCurrencyDefaults.map((entry) => {
                  const optionsForCurrency = selectedGroupObjects.filter((g) => g.currency === entry.currency)
                  return (
                    <Row gutter={8} align="middle" key={entry.currency}>
                      <Col span={5}>
                        <Tag color="cyan">{entry.currency}</Tag>
                      </Col>
                      <Col span={19}>
                        <Select
                          value={entry.groupId}
                          style={{ width: '100%' }}
                          options={optionsForCurrency.map((g) => ({ value: g.id, label: g.groupCode }))}
                          onChange={(gid) => {
                            const found = optionsForCurrency.find((g) => g.id === gid)
                            setFormCurrencyDefaults((prev) =>
                              prev.map((row) =>
                                row.currency === entry.currency ? { ...row, groupId: gid, groupCode: found?.groupCode || gid } : row
                              )
                            )
                          }}
                        />
                      </Col>
                    </Row>
                  )
                })}
              </Space>
            </Form.Item>
          )}

          <Row gutter={16}>
            <Col span={16}>
              <Form.Item label="可选杠杆（多选）" required>
                <Select
                  mode="tags"
                  value={formLeverages}
                  onChange={(vals) => {
                    setFormLeverages(vals)
                    if (vals.length > 0 && !vals.includes(formDefaultLeverage)) {
                      setFormDefaultLeverage(vals[0])
                    }
                  }}
                  options={DEFAULT_LEVERAGE_OPTIONS.map((v) => ({ value: v, label: `1:${v}` }))}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item label="默认杠杆（取自账户组/已选项）">
                <Select
                  value={formDefaultLeverage}
                  onChange={setFormDefaultLeverage}
                  options={formLeverages.map((v) => ({ value: v, label: `1:${v}` }))}
                />
              </Form.Item>
            </Col>
          </Row>

          {formEnv === 'DEMO' && (
            <Form.Item label="初始资金（仅模拟环境，按币种多选预设金额）" required>
              {formInitialFunds.length === 0 ? (
                <Text type="secondary">请先选择模拟账户组以按币种配置初始资金</Text>
              ) : (
                <Space direction="vertical" size={8} style={{ width: '100%' }}>
                  {formInitialFunds.map((fund) => (
                    <Row gutter={8} align="middle" key={fund.currency}>
                      <Col span={4}>
                        <Tag color="gold">{fund.currency}</Tag>
                      </Col>
                      <Col span={14}>
                        <Select
                          mode="tags"
                          value={fund.amounts}
                          style={{ width: '100%' }}
                          options={DEFAULT_INITIAL_FUND_PRESETS.map((v) => ({ value: v, label: `${v} ${fund.currency}` }))}
                          onChange={(amounts) =>
                            setFormInitialFunds((prev) => prev.map((row) => (row.currency === fund.currency ? { ...row, amounts } : row)))
                          }
                        />
                      </Col>
                      <Col span={6}>
                        <Select
                          value={fund.defaultAmount}
                          placeholder="默认资金"
                          style={{ width: '100%' }}
                          options={fund.amounts.map((a) => ({ value: a, label: `默认: ${a}` }))}
                          onChange={(defaultAmount) =>
                            setFormInitialFunds((prev) =>
                              prev.map((row) => (row.currency === fund.currency ? { ...row, defaultAmount } : row))
                            )
                          }
                        />
                      </Col>
                    </Row>
                  ))}
                </Space>
              )}
            </Form.Item>
          )}
        </Form>
      </Modal>
    </PageContainer>
  )
}
