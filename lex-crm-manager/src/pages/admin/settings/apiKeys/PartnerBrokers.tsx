import { useRequest } from 'ahooks'
import { Alert, Avatar, Col, Divider, Flex, Form, Input, Row, Select, Space, Switch, Tag, Typography } from 'antd'
import React from 'react'

import { type Broker, brokerError, brokers, getManagerKeys, type ManagerKey } from '@/services/api/settings/integrations'

import IntegrationTable, { httpsRule } from './IntegrationTable'

const links = [
  ['logoUrl', '标志图片'],
  ['websiteUrl', '官网'],
  ['openAccountUrl', '开户'],
  ['clientCenterUrl', '客户中心'],
  ['depositUrl', '入金'],
  ['withdrawalUrl', '出金'],
  ['helpUrl', '帮助中心']
] as const

function BrokerFields({ keys }: { keys: ManagerKey[] }) {
  const form = Form.useFormInstance<Broker>()
  const keyId = Form.useWatch('managerKeyId', form)
  const trading = Form.useWatch('trading', form)
  const selected = keys.find((key) => key.id === keyId)
  return (
    <>
      <Form.Item
        name="managerKeyId"
        label="Manager 密钥"
        rules={[{ required: true, message: '请选择已启用的 Manager 密钥' }]}
        extra={
          keyId && !selected ? (
            <Typography.Text type="warning">原密钥已停用或不存在，请重新选择。</Typography.Text>
          ) : selected && !selected.allowTradeRequest ? (
            '该密钥只允许查询，无法开启交易。'
          ) : undefined
        }
      >
        <Select
          showSearch
          optionFilterProp="label"
          placeholder="选择已启用的密钥"
          options={keys.map((key) => ({ value: key.id, label: key.name + ' · ' + key.maskedKey }))}
          onChange={(id) => {
            if (!keys.find((key) => key.id === id)?.allowTradeRequest) form.setFieldsValue({ trading: false, copyTrading: false })
          }}
        />
      </Form.Item>
      <Space size={36}>
        <Form.Item label="允许交易" name="trading" valuePropName="checked">
          <Switch
            disabled={!selected?.allowTradeRequest && !trading}
            onChange={(checked) => {
              if (!checked) form.setFieldValue('copyTrading', false)
            }}
          />
        </Form.Item>
        <Form.Item label="允许跟单" name="copyTrading" valuePropName="checked">
          <Switch disabled={!trading || !selected?.allowTradeRequest} />
        </Form.Item>
      </Space>
      <Divider orientation="left">券商链接</Divider>
      <Row gutter={16}>
        {links.map(([name, label]) => (
          <Col xs={24} sm={12} key={name}>
            <Form.Item name={name} label={label} rules={[httpsRule]}>
              <Input maxLength={1024} placeholder="https://" allowClear />
            </Form.Item>
          </Col>
        ))}
      </Row>
    </>
  )
}

export default function PartnerBrokers() {
  const { data: keys = [], error, loading, refresh } = useRequest(getManagerKeys)
  return (
    <Flex vertical gap={16}>
      {error ? (
        <Alert showIcon type="error" message={error.message} />
      ) : (
        !loading &&
        !keys.length && <Alert showIcon type="warning" message="没有可用的 Manager 密钥。请在 API Key 页签创建或启用密钥后刷新。" />
      )}
      <IntegrationTable<Broker>
        title="合作券商"
        api={brokers}
        nameLimit={256}
        initialValues={{ enabled: false, trading: false, copyTrading: false }}
        loading={loading}
        onRefresh={refresh}
        canCreate={keys.length > 0 && !error}
        validate={(value) => brokerError(value, keys)}
        columns={[
          {
            title: '券商名称',
            render: (_, { value }) => (
              <Space>
                <Avatar src={value.logoUrl?.startsWith(window.location.origin + '/') ? value.logoUrl : undefined}>
                  {Array.from(value.name)[0]?.toUpperCase()}
                </Avatar>
                {value.name}
              </Space>
            )
          },
          {
            title: 'Manager 密钥',
            render: (_, { value }) => {
              const key = keys.find((item) => item.id === value.managerKeyId)
              if (loading || error) return '—'
              if (!key) return <Tag color="warning">密钥已停用或不存在</Tag>
              return (
                <Flex vertical align="start">
                  {key.name}
                  <Typography.Text type="secondary">{key.maskedKey}</Typography.Text>
                  {value.trading && !key.allowTradeRequest && <Tag color="warning">密钥无交易权限</Tag>}
                </Flex>
              )
            }
          },
          {
            title: '交易权限',
            width: 140,
            render: (_, { value }) =>
              value.trading ? (
                <>
                  <Tag color="blue">交易</Tag>
                  {value.copyTrading && <Tag color="cyan">跟单</Tag>}
                </>
              ) : (
                '仅查询'
              )
          }
        ]}
      >
        <BrokerFields keys={keys} />
      </IntegrationTable>
    </Flex>
  )
}
