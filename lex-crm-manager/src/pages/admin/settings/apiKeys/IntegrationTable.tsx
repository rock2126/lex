import { PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { useRequest } from 'ahooks'
import { Alert, Button, Col, Flex, Form, Input, message, Modal, Popconfirm, Row, Space, Switch, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import React, { useState } from 'react'

import { type Collection, type Saved, validUrl } from '@/services/api/settings/integrations'

export const httpsRule = {
  validator: async (_: unknown, value?: string) => {
    if (value && !validUrl(value)) throw new Error('请输入不含凭据的完整 HTTPS 地址')
  }
}

interface Props<T> {
  title: string
  api: Collection<T>
  columns: ColumnsType<Saved<T>>
  nameLimit: number
  initialValues: Partial<T>
  validate: (value: T) => string | undefined
  children: React.ReactNode
  onRefresh?: () => void
  loading?: boolean
  canCreate?: boolean
}

export default function IntegrationTable<T extends { name: string; enabled: boolean }>({
  title,
  api,
  columns,
  nameLimit,
  initialValues,
  validate,
  children,
  onRefresh,
  loading,
  canCreate = true
}: Props<T>) {
  const { data = [], error, loading: fetching, refresh, mutate } = useRequest(api.list)
  const [editor, setEditor] = useState<{ record?: Saved<T> }>()
  const [form] = Form.useForm<T>()
  const [modal, context] = Modal.useModal()
  const [saving, setSaving] = useState(false)
  const busy = loading || fetching || saving
  const current = editor?.record

  const save = async (value: T, record?: Saved<T>) => {
    if (editor || value.enabled) {
      const problem = validate(value)
      if (problem) return message.error(problem)
    }
    if (
      record?.value.enabled &&
      !value.enabled &&
      !(await modal.confirm({
        title: '确认禁用“' + record.value.name + '”？',
        okText: '禁用',
        cancelText: '取消'
      }))
    )
      return
    setSaving(true)
    try {
      const saved = await api.save(value, record)
      mutate([saved, ...data.filter((item) => item.id !== saved.id)])
      setEditor(undefined)
      message.success(title + '已保存')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (record: Saved<T>) => {
    setSaving(true)
    try {
      await api.remove(record)
      mutate(data.filter((item) => item.id !== record.id))
      message.success(title + '已删除')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Flex vertical gap={16}>
      {context}
      <Flex wrap gap={12} justify="space-between" align="center">
        <Typography.Text type="secondary">
          共 {data.length} 个{title}，已启用 {data.filter((item) => item.value.enabled).length} 个
        </Typography.Text>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            loading={fetching || loading}
            disabled={saving}
            onClick={() => {
              refresh()
              onRefresh?.()
            }}
          >
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} disabled={busy || !!error || !canCreate} onClick={() => setEditor({})}>
            添加{title}
          </Button>
        </Space>
      </Flex>
      {error ? (
        <Alert type="error" showIcon message={error.message} />
      ) : (
        <Table<Saved<T>>
          rowKey="id"
          loading={fetching}
          dataSource={data}
          scroll={{ x: 860 }}
          pagination={{ hideOnSinglePage: true, showSizeChanger: true }}
          columns={[
            ...columns,
            {
              title: '状态',
              width: 90,
              render: (_, { value }) => <Tag color={value.enabled ? 'success' : 'default'}>{value.enabled ? '启用' : '禁用'}</Tag>
            },
            { title: '更新时间', width: 175, render: (_, record) => new Date(record.updatedAt).toLocaleString() },
            {
              title: '操作',
              fixed: 'right',
              width: 190,
              render: (_, record) => (
                <Space size={4}>
                  <Button size="small" type="link" disabled={busy} onClick={() => setEditor({ record })}>
                    编辑
                  </Button>
                  <Button
                    size="small"
                    type="link"
                    disabled={busy}
                    onClick={() => save({ ...record.value, enabled: !record.value.enabled }, record)}
                  >
                    {record.value.enabled ? '禁用' : '启用'}
                  </Button>
                  <Popconfirm
                    title={'确认删除“' + record.value.name + '”？'}
                    okText="删除"
                    okButtonProps={{ danger: true }}
                    cancelText="取消"
                    onConfirm={() => remove(record)}
                  >
                    <Button size="small" type="link" danger disabled={busy}>
                      删除
                    </Button>
                  </Popconfirm>
                </Space>
              )
            }
          ]}
        />
      )}
      <Modal
        title={(current ? '编辑' : '添加') + title}
        width={800}
        open={!!editor}
        destroyOnHidden
        maskClosable={false}
        onCancel={() => !saving && setEditor(undefined)}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
        onOk={form.submit}
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={current?.value || initialValues}
          clearOnDestroy
          disabled={saving}
          onFinish={(value) => save({ ...value, name: value.name.trim() }, current)}
        >
          <Row gutter={16}>
            <Col span={18}>
              <Form.Item
                label={title + '名称'}
                name="name"
                rules={[
                  { required: true, whitespace: true, message: '请输入' + title + '名称' },
                  {
                    validator: async (_, name: string) => {
                      if (
                        name &&
                        data.some((item) => item.id !== current?.id && item.value.name.trim().toLowerCase() === name.trim().toLowerCase())
                      )
                        throw new Error(title + '名称已存在')
                    }
                  }
                ]}
              >
                <Input maxLength={nameLimit} showCount />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item name="enabled" label="状态" valuePropName="checked">
                <Switch checkedChildren="启用" unCheckedChildren="禁用" />
              </Form.Item>
            </Col>
          </Row>
          {children}
        </Form>
      </Modal>
    </Flex>
  )
}
