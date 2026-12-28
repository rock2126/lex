import { FormattedMessage, useAccess, useIntl } from '@umijs/max'
import { Button, Form, Input, Modal, Switch } from 'antd'
import { useEffect, useState } from 'react'

import { UpdateAccount } from '@/services/api/tradeCore/account'
import { message } from '@/utils/message'

import { useAccountLabels } from '../../../labels'

type Props = {
  initialValues: Account.AccountPageListItem
  reload: (params: API.IdParam) => void
}
type Values = { enabled: boolean; isTrade: boolean; name: string; remark?: string }

export default function Permission({ initialValues: account, reload }: Props) {
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)
  const canEdit = useAccess().canAction('customer:account:edit')
  const intl = useIntl()
  const text = useAccountLabels()
  const { id, status, name, isTrade, remark } = account
  const locked = status !== 'ENABLE' && status !== 'DISABLED'

  useEffect(() => {
    form.setFieldsValue({ enabled: status === 'ENABLE', name, isTrade, remark })
  }, [form, id, status, name, isTrade, remark])

  const submit = (values: Values) => {
    if (!id || !canEdit || saving) return
    const patch: Account.UpdateAccount = { id }
    if (values.name.trim() !== name) patch.name = values.name.trim()
    if ((values.remark || '') !== (remark || '')) patch.remark = values.remark || ''
    if (!locked && values.enabled !== (status === 'ENABLE')) patch.status = values.enabled ? 'ENABLE' : 'DISABLED'
    if (!locked && values.isTrade !== isTrade) patch.isTrade = values.isTrade
    if (Object.keys(patch).length === 1) return

    async function save() {
      setSaving(true)
      try {
        const result = await UpdateAccount(patch)
        if (result.success) {
          message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
          reload({ id })
        }
      } finally {
        setSaving(false)
      }
    }
    if (patch.status === 'DISABLED') Modal.confirm({ title: text('disable'), content: '#' + id, onOk: save })
    else return save()
  }

  return (
    <Form form={form} layout="vertical" disabled={!id || !canEdit || saving} onFinish={submit} className="max-w-lg">
      <Form.Item name="name" label={<FormattedMessage id="mt.zhanghumingcheng" />} rules={[{ required: true, whitespace: true }]}>
        <Input maxLength={255} />
      </Form.Item>
      <Form.Item name="remark" label={<FormattedMessage id="mt.beizhu" />}>
        <Input.TextArea maxLength={1024} rows={3} />
      </Form.Item>
      {locked ? (
        <div>{text('readonly')}</div>
      ) : (
        <div className="flex gap-7">
          <Form.Item name="enabled" valuePropName="checked" label={<FormattedMessage id="mt.qiyongzhanghudenglu" />}>
            <Switch />
          </Form.Item>
          <Form.Item name="isTrade" valuePropName="checked" label={<FormattedMessage id="mt.qiyongjiaoyi" />}>
            <Switch />
          </Form.Item>
        </div>
      )}
      {canEdit && (
        <Button htmlType="submit" type="primary" loading={saving}>
          <FormattedMessage id="common.save" />
        </Button>
      )}
    </Form>
  )
}
