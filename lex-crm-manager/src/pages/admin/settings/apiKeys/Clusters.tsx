import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Col, Divider, Form, Input, InputNumber, Row, Space, Switch, Typography } from 'antd'
import React from 'react'

import { type Cluster, clusterError, clusters, validUrl } from '@/services/api/settings/integrations'

import IntegrationTable from './IntegrationTable'

const newNode = { name: '', url: '', enabled: true, weight: 1 }

export default function Clusters() {
  return (
    <IntegrationTable<Cluster>
      title="集群"
      api={clusters}
      nameLimit={128}
      initialValues={{ enabled: false, nodes: [newNode] }}
      validate={clusterError}
      columns={[
        { title: '集群名称', dataIndex: ['value', 'name'] },
        { title: '区域', dataIndex: ['value', 'region'] },
        {
          title: '已启用节点 / 总数',
          render: (_, { value }) => value.nodes.filter((node) => node.enabled).length + ' / ' + value.nodes.length
        }
      ]}
    >
      <Form.Item name="region" label="区域" rules={[{ required: true, whitespace: true, message: '请输入区域' }]}>
        <Input maxLength={64} />
      </Form.Item>
      <Divider orientation="left">节点配置</Divider>
      <Form.List name="nodes">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ name, key }) => (
              <Row key={key} gutter={10} align="top">
                <Col xs={24} md={5}>
                  <Form.Item
                    name={[name, 'name']}
                    label="节点名称"
                    rules={[{ required: true, whitespace: true, message: '请输入节点名称' }]}
                  >
                    <Input maxLength={128} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={10}>
                  <Form.Item
                    name={[name, 'url']}
                    label="节点地址"
                    rules={[
                      { required: true, message: '请输入节点地址' },
                      {
                        validator: async (_, value: string) => {
                          if (value && !validUrl(value, true)) throw new Error('仅支持 HTTPS 或 WSS，不能含凭据、查询或片段')
                        }
                      }
                    ]}
                  >
                    <Input maxLength={1024} placeholder="https:// 或 wss://" />
                  </Form.Item>
                </Col>
                <Col xs={10} md={4}>
                  <Form.Item
                    name={[name, 'weight']}
                    label="权重"
                    rules={[{ required: true, type: 'integer', min: 1, max: 100, message: '请输入 1 至 100 的整数' }]}
                  >
                    <InputNumber style={{ width: '100%' }} min={1} max={100} />
                  </Form.Item>
                </Col>
                <Col xs={8} md={3}>
                  <Form.Item name={[name, 'enabled']} label="启用" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={6} md={2}>
                  <Button
                    danger
                    type="text"
                    style={{ marginTop: 30 }}
                    aria-label="移除节点"
                    icon={<DeleteOutlined />}
                    disabled={fields.length <= 1}
                    onClick={() => remove(name)}
                  />
                </Col>
              </Row>
            ))}
            <Space wrap>
              <Button type="dashed" disabled={fields.length >= 32} icon={<PlusOutlined />} onClick={() => add({ ...newNode })}>
                添加节点（{fields.length}/32）
              </Button>
              <Typography.Text type="secondary">保存仅更新配置，不会部署节点。</Typography.Text>
            </Space>
          </>
        )}
      </Form.List>
    </IntegrationTable>
  )
}
