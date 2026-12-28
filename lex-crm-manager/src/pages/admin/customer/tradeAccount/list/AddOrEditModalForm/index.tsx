import { CopyOutlined, ReloadOutlined } from '@ant-design/icons'
import { ProFormSelect, ProFormText } from '@ant-design/pro-components'
import { useAccess, useIntl } from '@umijs/max'
import { Button, Checkbox, Form, Input, message as antdMessage, Select, Space } from 'antd'
import { useEffect, useRef, useState } from 'react'

import Modal from '@/components/Admin/ModalForm'
import { getClientList } from '@/services/api/crm/customer'
import { AddAccount, openingGroups } from '@/services/api/tradeCore/account'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import { message } from '@/utils/message'
import { push } from '@/utils/navigator'

import { buildDefaultAccountName, canOpenTradeAccountForClient, generateAccountPassword, SYSTEM_USER_ID } from '../../../parityUtils'
import { useAccountLabels } from '../../labels'

type Props = {
  client?: Customer.ListItem
  reload?: () => void
}

type FormValues = Account.CreateAccount & {
  systemOwned?: boolean
  autoOpenDetail?: boolean
}

const LEVERAGE_OPTIONS = [1, 10, 20, 50, 100, 200, 300, 400, 500, 1000, 2000, 5000].map((v) => ({
  label: `1:${v}`,
  value: v
}))

function ownerName(client: Customer.ListItem) {
  return client.userInfo?.realName || client.userInfo?.name || ''
}

function ownerOption(client: Customer.ListItem) {
  const check = canOpenTradeAccountForClient(client)
  return {
    value: client.id,
    label: [client.id, ownerName(client), client.userInfo?.account].filter(Boolean).join(' · '),
    name: ownerName(client),
    disabled: !check.allowed
  }
}

export default function OpenAccount({ client, reload }: Props) {
  const access = useAccess()
  const intl = useIntl()
  const text = useAccountLabels()
  const [form] = Form.useForm<FormValues>()
  const submitting = useRef(false)
  const [systemOwned, setSystemOwned] = useState(false)
  const [autoOpenDetail, setAutoOpenDetail] = useState(true)
  const selected = Form.useWatch('clientId', form)
  const ownerId = systemOwned ? SYSTEM_USER_ID : client?.id || selected

  useEffect(() => {
    form.setFieldsValue({
      masterPassword: generateAccountPassword(8),
      investorPassword: generateAccountPassword(8),
      leverage: 500
    })
  }, [form])

  if (!access.canAction('customer:account:edit')) return null
  const owner = client && ownerOption(client)
  const trigger = (
    <Button type={client ? 'link' : 'primary'} disabled={owner?.disabled}>
      + {text('open')}
    </Button>
  )
  if (owner?.disabled) return trigger

  const copyValue = (field: 'masterPassword' | 'investorPassword') => {
    const val = form.getFieldValue(field)
    if (val && navigator.clipboard) {
      navigator.clipboard.writeText(String(val)).then(() => message.info(intl.formatMessage({ id: 'common.opSuccess' })))
    }
  }

  const handleResetDefaults = () => {
    setSystemOwned(false)
    setAutoOpenDetail(true)
    form.setFieldsValue({
      clientId: owner?.value,
      name: owner ? owner.name : buildDefaultAccountName(),
      accountGroupId: undefined,
      leverage: 500,
      masterPassword: generateAccountPassword(8),
      investorPassword: generateAccountPassword(8),
      remark: ''
    })
  }

  return (
    <Modal<FormValues>
      title={text('open')}
      trigger={trigger}
      form={form}
      width={560}
      initialValues={{
        clientId: owner?.value,
        name: owner?.name || buildDefaultAccountName(),
        leverage: 500,
        masterPassword: generateAccountPassword(8),
        investorPassword: generateAccountPassword(8)
      }}
      onFinish={async (values) => {
        if (submitting.current) return false
        submitting.current = true
        try {
          const targetClientId = systemOwned ? SYSTEM_USER_ID : owner?.value || values.clientId || SYSTEM_USER_ID
          const result = await AddAccount({
            clientId: targetClientId,
            accountGroupId: values.accountGroupId,
            name: (values.name || buildDefaultAccountName()).trim(),
            remark: values.remark?.trim(),
            leverage: values.leverage,
            masterPassword: values.masterPassword,
            investorPassword: values.investorPassword
          })
          if (!result.success) {
            antdMessage.error(result?.msg || intl.formatMessage({ id: 'common.opFailed' }))
            return false
          }
          message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
          reload?.()
          if (autoOpenDetail && typeof result.data === 'string' && /^\d+$/.test(result.data)) {
            push('/customer/account/edit/' + result.data)
          }
          return true
        } finally {
          submitting.current = false
        }
      }}
    >
      {!owner && (
        <Form.Item>
          <Checkbox
            checked={systemOwned}
            onChange={(e) => {
              const checked = e.target.checked
              setSystemOwned(checked)
              if (checked) {
                form.setFieldsValue({ clientId: SYSTEM_USER_ID, name: buildDefaultAccountName() })
              } else {
                form.setFieldsValue({ clientId: undefined, name: '' })
              }
            }}
          >
            {text('systemUser')}
          </Checkbox>
        </Form.Item>
      )}

      {!systemOwned && (
        <ProFormSelect
          name="clientId"
          label={intl.formatMessage({ id: 'mt.suoshukehu' })}
          placeholder={text('owner')}
          disabled={!!owner}
          options={owner ? [owner] : undefined}
          showSearch
          debounceTime={350}
          request={
            owner
              ? undefined
              : async ({ keyWords }) => {
                  const params = { current: 1, size: 20, keyword: keyWords?.trim(), clientStatus: 1 }
                  const res = await getClientList(params)
                  return (res.data?.records || []).map(ownerOption)
                }
          }
          fieldProps={{
            filterOption: false,
            onChange: (_, option) => {
              form.resetFields(['accountGroupId'])
              if (option && !Array.isArray(option)) {
                form.setFieldValue('name', option.name || buildDefaultAccountName())
              }
            }
          }}
        />
      )}

      <ProFormText
        name="name"
        label={intl.formatMessage({ id: 'mt.zhanghumingcheng' })}
        rules={[{ required: true, whitespace: true, max: 64 }]}
        disabled={!systemOwned && Boolean(ownerId && ownerId !== SYSTEM_USER_ID && (owner?.name || form.getFieldValue('name')))}
        fieldProps={{ maxLength: 64 }}
      />

      <ProFormSelect
        name="accountGroupId"
        label={intl.formatMessage({ id: 'mt.zhanghuzu' })}
        rules={[{ required: true }]}
        showSearch
        disabled={!ownerId}
        params={{ ownerId }}
        request={async ({ ownerId: currentOwnerId }) => {
          if (!currentOwnerId) return []
          if (currentOwnerId === SYSTEM_USER_ID) {
            const res = await getAccountGroupPageList({ current: 1, size: 200 })
            return (res.data?.records || []).map((group) => ({
              value: String(group.id),
              label: [group.groupName, intl.formatMessage({ id: group.isSimulate ? 'mt.moni' : 'mt.zhenshi' }), group.currencyUnit].join(
                ' · '
              ),
              disabled: !group.id
            }))
          }
          const res = await openingGroups(currentOwnerId)
          return (res.data || []).map((group) => ({
            value: String(group.id),
            label: [group.groupName, intl.formatMessage({ id: group.isSimulate ? 'mt.moni' : 'mt.zhenshi' }), group.currencyUnit].join(
              ' · '
            ),
            disabled: !group.id
          }))
        }}
      />

      <Form.Item name="leverage" label={text('leverage')}>
        <Select options={LEVERAGE_OPTIONS} />
      </Form.Item>

      <Form.Item label={text('masterPassword')} required>
        <Space.Compact style={{ width: '100%' }}>
          <Form.Item name="masterPassword" noStyle rules={[{ required: true, min: 8, max: 64 }]}>
            <Input />
          </Form.Item>
          <Button icon={<ReloadOutlined />} onClick={() => form.setFieldValue('masterPassword', generateAccountPassword(8))} />
          <Button icon={<CopyOutlined />} onClick={() => copyValue('masterPassword')} />
        </Space.Compact>
      </Form.Item>

      <Form.Item label={text('investorPassword')} required>
        <Space.Compact style={{ width: '100%' }}>
          <Form.Item name="investorPassword" noStyle rules={[{ required: true, min: 8, max: 64 }]}>
            <Input />
          </Form.Item>
          <Button icon={<ReloadOutlined />} onClick={() => form.setFieldValue('investorPassword', generateAccountPassword(8))} />
          <Button icon={<CopyOutlined />} onClick={() => copyValue('investorPassword')} />
        </Space.Compact>
      </Form.Item>

      <ProFormText name="remark" label={intl.formatMessage({ id: 'mt.beizhu' })} fieldProps={{ maxLength: 256 }} />

      <Space style={{ width: '100%', justifyContent: 'space-between' }}>
        <Checkbox checked={autoOpenDetail} onChange={(e) => setAutoOpenDetail(e.target.checked)}>
          {text('autoOpenDetail')}
        </Checkbox>
        <Button size="small" onClick={handleResetDefaults}>
          {text('resetDefault')}
        </Button>
      </Space>
    </Modal>
  )
}
