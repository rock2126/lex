import { DeleteOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { useRequest } from 'ahooks'
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Flex,
  Form,
  Input,
  message,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography
} from 'antd'
import React, { useState } from 'react'

import {
  getPersonalization,
  periods,
  type Personalization as Settings,
  publishDraft,
  saveDraft
} from '@/services/api/settings/integrations'
import { getOpeningGroups, type OpeningGroupOption } from '@/services/api/tradeCore/openAccountSetting'
import { getAllSymbols } from '@/services/api/tradeCore/symbol'

import { httpsRule } from './IntegrationTable'

const companyFields = [
  ['companyName', '公司名称'],
  ['companyEmail', '公司邮箱'],
  ['companyPhone', '联系电话'],
  ['companyAddress', '公司地址'],
  ['copyright', '版权信息']
] as const

const devices = [
  ['pc', '电脑端'],
  ['app', '移动端'],
  ['web', '网页端']
] as const
const documents = [
  ['risk', '风险提示'],
  ['privacy', '隐私政策'],
  ['disclaimer', '免责声明']
] as const

async function loadSettings() {
  const [editions, groups, symbols] = await Promise.all([getPersonalization(), getOpeningGroups(), getAllSymbols()])
  return {
    ...editions,
    groups:
      groups?.success && Array.isArray(groups.data)
        ? groups.data
            .filter((group: OpeningGroupOption) => group.enabled && group.id)
            .map((group: OpeningGroupOption) => ({
              value: group.id,
              label: group.groupCode === group.groupName ? group.groupName : group.groupName + ' · ' + group.groupCode
            }))
        : undefined,
    symbols:
      symbols?.success && Array.isArray(symbols.data)
        ? Array.from(new Set(symbols.data.map((item: Symbol.AllSymbolItem) => item.symbol).filter(Boolean)), (symbol) => ({
            value: symbol,
            label: symbol
          }))
        : undefined
  }
}

function ThemeColor({ value, onChange }: { value?: string; onChange?: (color: string) => void }) {
  return (
    <Space.Compact block>
      <Input
        type="color"
        aria-label="选择主题色"
        style={{ width: 60, padding: 3 }}
        value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#1677ff'}
        onChange={(e) => onChange?.(e.target.value)}
      />
      <Input aria-label="主题色值" value={value} maxLength={7} onChange={(e) => onChange?.(e.target.value)} />
    </Space.Compact>
  )
}

export default function Personalization() {
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState<'save' | 'publish'>()
  const { data, error, loading, refresh, mutate } = useRequest(loadSettings, { onSuccess: () => setDirty(false) })
  const { draft, published, groups, symbols } = data || {}
  const refreshButton = (
    <Button icon={<ReloadOutlined />} disabled={!!busy} loading={loading} onClick={dirty ? undefined : refresh}>
      刷新
    </Button>
  )

  if (loading) return <Spin />
  if (error || !data)
    return <Alert type="error" showIcon message={error?.message || '读取个性化配置失败'} action={<Button onClick={refresh}>重试</Button>} />

  const save = async (value: Settings) => {
    setBusy('save')
    try {
      const saved = await saveDraft({ ...value, name: value.name.trim() }, draft)
      mutate({ ...data, draft: saved })
      setDirty(false)
      message.success('草稿已保存')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setBusy(undefined)
    }
  }
  const publish = async () => {
    if (!draft || dirty || busy) return
    setBusy('publish')
    try {
      const saved = await publishDraft(draft)
      mutate({ ...data, published: saved })
      message.success('个性化配置已发布')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setBusy(undefined)
    }
  }

  const initial = draft?.value
  const canPublish = !!draft && !dirty && !busy && published?.revision !== draft.revision
  return (
    <Flex vertical gap={16}>
      <Flex justify="space-between" align="center" wrap gap={12}>
        <Space wrap>
          <Tag color="blue">{draft ? '草稿 v' + draft.revision : '暂无草稿'}</Tag>
          {dirty && <Tag color="orange">有未保存的修改</Tag>}
          {published ? (
            <Tag color="success">
              已发布 v{published.revision} · {new Date(published.updatedAt).toLocaleString()}
            </Tag>
          ) : (
            <Tag>未发布</Tag>
          )}
        </Space>
        <Space wrap>
          {dirty ? (
            <Popconfirm title="放弃未保存的修改并刷新？" okText="刷新" cancelText="取消" onConfirm={refresh}>
              {refreshButton}
            </Popconfirm>
          ) : (
            refreshButton
          )}
          <Button form="personalization" htmlType="submit" loading={busy === 'save'} disabled={!!busy || (!dirty && !!draft)}>
            保存草稿
          </Button>
          <Popconfirm
            title={'确认发布草稿 v' + draft?.revision + '？'}
            description="此版本将替换当前已发布的配置。"
            disabled={!canPublish}
            okText="发布"
            cancelText="取消"
            onConfirm={publish}
          >
            <Button type="primary" disabled={!canPublish} loading={busy === 'publish'}>
              发布
            </Button>
          </Popconfirm>
        </Space>
      </Flex>
      {(!groups || !symbols) && (
        <Alert
          showIcon
          type="warning"
          message={
            !groups && !symbols ? '账户组和品种列表加载失败，请刷新重试' : (!groups ? '账户组' : '品种') + '列表加载失败，请刷新重试'
          }
        />
      )}
      <Form<Settings>
        layout="vertical"
        id="personalization"
        key={draft?.revision}
        disabled={!!busy}
        scrollToFirstError
        onFinish={save}
        onValuesChange={() => setDirty(true)}
        initialValues={{
          themeColor: '#1677ff',
          ...initial,
          defaultSymbols: initial?.defaultSymbols || [],
          charts: { pc: initial?.charts?.pc || [], app: initial?.charts?.app || [], web: initial?.charts?.web || [] },
          documents: initial?.documents || {}
        }}
      >
        <Divider orientation="left">品牌与公司信息</Divider>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item name="name" label="品牌名称" rules={[{ required: true, whitespace: true, message: '请输入品牌名称' }]}>
              <Input maxLength={128} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="themeColor"
              label="主题色"
              rules={[{ required: true, pattern: /^#[0-9a-f]{6}$/i, message: '请输入 #RRGGBB 格式的颜色值' }]}
            >
              <ThemeColor />
            </Form.Item>
          </Col>
          {(
            [
              ['logoUrl', '品牌标志'],
              ['iconUrl', '应用图标'],
              ['websiteUrl', '公司官网']
            ] as const
          ).map(([name, label]) => (
            <Col xs={24} md={12} xl={8} key={name}>
              <Form.Item name={name} label={label} rules={[httpsRule]}>
                <Input maxLength={1024} placeholder="https://" allowClear />
              </Form.Item>
            </Col>
          ))}
          {companyFields.map(([name, label]) => (
            <Col xs={24} md={12} xl={8} key={name}>
              <Form.Item
                name={name}
                label={label}
                rules={name === 'companyEmail' ? [{ type: 'email', message: '请输入有效的邮箱地址' }] : undefined}
              >
                <Input maxLength={256} allowClear />
              </Form.Item>
            </Col>
          ))}
        </Row>
        <Divider orientation="left">默认交易设置</Divider>
        <Row gutter={16}>
          <Col xs={24} md={8}>
            <Form.Item name="defaultGroupId" label="默认账户组">
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="选择已启用的账户组"
                options={groups}
                disabled={!groups || !!busy}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={16}>
            <Form.Item name="defaultSymbols" label="默认品种">
              <Select
                mode="multiple"
                allowClear
                maxCount={100}
                maxTagCount="responsive"
                options={symbols}
                disabled={!symbols || !!busy}
                placeholder="选择品种，最多 100 个"
              />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={[16, 16]}>
          {devices.map(([device, label]) => (
            <Col xs={24} xl={8} key={device}>
              <Form.List name={['charts', device]}>
                {(fields, { add, remove }) => (
                  <Card
                    size="small"
                    title={label + '默认图表'}
                    extra={<Typography.Text type="secondary">{fields.length}/7</Typography.Text>}
                  >
                    {fields.map(({ name, key }) => (
                      <Flex key={key} gap={8}>
                        <Form.Item
                          style={{ flex: 1, minWidth: 0 }}
                          name={[name, 'symbol']}
                          rules={[{ required: true, message: '请选择品种' }]}
                        >
                          <Select showSearch options={symbols} disabled={!symbols || !!busy} placeholder="品种" />
                        </Form.Item>
                        <Form.Item style={{ width: 90 }} name={[name, 'period']} rules={[{ required: true, message: '请选择周期' }]}>
                          <Select placeholder="周期" options={periods.map((period) => ({ value: period, label: period }))} />
                        </Form.Item>
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          aria-label={'移除' + label + '图表'}
                          onClick={() => remove(name)}
                        />
                      </Flex>
                    ))}
                    <Button
                      block
                      type="dashed"
                      icon={<PlusOutlined />}
                      disabled={!!busy || !symbols?.length || fields.length >= 7}
                      onClick={() => add({ period: 'H1' })}
                    >
                      添加图表
                    </Button>
                  </Card>
                )}
              </Form.List>
            </Col>
          ))}
        </Row>
        <Divider orientation="left">法律文档</Divider>
        <Tabs
          items={documents.map(([name, label]) => ({
            key: name,
            label,
            forceRender: true,
            children: (
              <Form.Item name={['documents', name]}>
                <Input.TextArea aria-label={label} rows={6} maxLength={50000} showCount placeholder={'输入' + label + '正文'} />
              </Form.Item>
            )
          }))}
        />
      </Form>
    </Flex>
  )
}
