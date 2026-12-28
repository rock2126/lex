import { ProFormRadio, ProFormTextArea } from '@ant-design/pro-components'
import { useAccess, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Checkbox, DatePicker, Form } from 'antd'
import dayjs from 'dayjs'
import { useRef } from 'react'

import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import FormText from '@/components/Admin/Form/ProFormText'
import Modal from '@/components/Admin/ModalForm'
import { getEnum } from '@/constants/enum'
import { getClientGroupList } from '@/services/api/crm/clientGroup'
import { getClientList } from '@/services/api/crm/customer'
import { submitEmailSend } from '@/services/api/email/emailSend'
import { submitMessageSend } from '@/services/api/message/messageSend'
import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import { message } from '@/utils/message'

import { isFuture, messageText, recipientFields, SendForm, sendRequest, validId } from './messageForm'

type Props = {
  channel: 'email' | 'station-msg'
  info: EmailSend.EmailSendListItem | MessageSend.MessageSendListItem | null
  reload: () => void
  onClose: () => void
}

export default function SendModal({ channel, info, reload, onClose }: Props) {
  const intl = useIntl()
  const t = (id: string) => intl.formatMessage({ id })
  const text = messageText(intl.locale)
  const email = channel === 'email'
  const canSend = useAccess().canAction(email ? 'msg:email' : 'msg:station-msg')
  const readOnly = info !== null
  const [form] = Form.useForm<SendForm>()
  const immediate = Form.useWatch('immediateSend', form)
  const scope: SendForm['recipientType'] = Form.useWatch('recipientType', form)
  const sending = useRef(false)
  const { data: clients, run: search, loading } = useRequest(getClientList, { manual: true, debounceWait: 300 })
  const { data: clientGroups } = useRequest(() => getClientGroupList({ current: 1, size: 999 }), {
    ready: canSend && !readOnly && scope === 'CLIENT_GROUP'
  })
  const { data: accountGroups } = useRequest(() => getAccountGroupPageList({ current: 1, size: 999 }), {
    ready: canSend && !readOnly && scope === 'ACCOUNT_TYPE'
  })
  const groupOptions =
    (scope === 'CLIENT_GROUP' ? clientGroups : accountGroups)?.data?.records
      ?.filter((item) => validId(item.id))
      .map((item) => ({ label: item.groupName, value: String(item.id) })) || []
  const clientOptions = (clients?.data?.records || [])
    .filter((item) => validId(item.id) && (!email || item.userInfo?.email?.trim()))
    .map((item) => ({
      label: [item.userInfo?.account, item.userInfo?.name, item.userInfo?.email].filter(Boolean).join(' · ') || item.id,
      value: String(item.id)
    }))

  const initialValues = info
    ? {
        ...info,
        scheduledTime: info.scheduledTime ? dayjs(info.scheduledTime) : undefined,
        userUid: info.userUid?.split(','),
        accountGroupId: info.accountGroupId?.split(','),
        clientGroupIds: info.clientGroupIds?.split(',')
      }
    : { immediateSend: 'IMMEDIATE', recipientType: 'CUSTOMER' }

  if (!canSend) return null
  return (
    <Modal<SendForm>
      title={
        email ? t(readOnly ? 'mt.chakanfasongyoujian' : 'mt.xinzengfasongyoujian') : t(readOnly ? 'mt.chakangongao' : 'mt.xinzhenggonggao')
      }
      width={760}
      open
      form={form}
      initialValues={initialValues}
      dateFormatter={false}
      hiddenSubmitter={readOnly}
      onCancel={() => {
        if (!sending.current) onClose()
      }}
      onFinish={async (values) => {
        if (readOnly || !canSend || sending.current) return false
        const body = sendRequest(values)
        if (!body) {
          message.info(t('mt.qingwanshanbitianxiang'))
          return false
        }
        sending.current = true
        try {
          const res = await (email ? submitEmailSend(body) : submitMessageSend(body))
          if (!res?.success) return false
          message.info(t('common.opSuccess'))
          reload()
          onClose()
          return true
        } finally {
          sending.current = false
        }
      }}
    >
      <div className="grid gap-y-5 my-5 gap-x-7 grid-cols-2">
        <ProFormRadio.Group
          name="immediateSend"
          rules={[{ required: true }]}
          label={t('mt.fasongfangshi')}
          options={getEnum().enumToOptions('MessageSendType')}
          disabled={readOnly}
        />
        {immediate === 'SCHEDULED' && (
          <Form.Item
            name="scheduledTime"
            preserve={false}
            label={t('mt.dingshifasongshijian')}
            rules={[{ required: true, validator: (_, value) => (isFuture(value) ? Promise.resolve() : Promise.reject(text.future)) }]}
          >
            <DatePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              disabledDate={(date) => date.isBefore(dayjs(), 'day')}
              style={{ width: '100%', height: 40 }}
              disabled={readOnly}
            />
          </Form.Item>
        )}
        <ProFormRadio.Group
          name="recipientType"
          rules={[{ required: true }]}
          label={t('mt.jieshouduixiang')}
          options={getEnum().enumToOptions('MessageRecipientType')}
          disabled={readOnly}
        />
        {scope === 'ALL_USERS' && !readOnly && (
          <Form.Item
            name="confirmAll"
            preserve={false}
            valuePropName="checked"
            rules={[{ validator: (_, checked) => (checked ? Promise.resolve() : Promise.reject(text.confirm)) }]}
          >
            <Checkbox>{text.confirm}</Checkbox>
          </Form.Item>
        )}
        {(scope === 'CLIENT_GROUP' || scope === 'ACCOUNT_TYPE') && (
          <ProFormSelect
            key={scope}
            name={recipientFields[scope]}
            preserve={false}
            required
            label={t(scope === 'CLIENT_GROUP' ? 'mt.clientGroup' : 'mt.zhanghuleixing')}
            mode="multiple"
            options={groupOptions}
            disabled={readOnly}
          />
        )}
        {scope === 'CUSTOMER' && (
          <ProFormSelect
            name="userUid"
            label={t('mt.kehu')}
            placeholder={text.search}
            preserve={false}
            required
            mode="multiple"
            disabled={readOnly}
            options={clientOptions}
            fieldProps={{
              loading,
              filterOption: false,
              onSearch: (value) => {
                const query = value.trim()
                if (query)
                  search({
                    current: 1,
                    size: 30,
                    ...(query.includes('@') || (email && !/^\d+$/.test(query)) ? { email: query } : { userAccount: query })
                  })
              }
            }}
          />
        )}
        <FormText
          name="title"
          maxLength={email ? 512 : 64}
          label={t('mt.biaoti')}
          rules={[{ required: true, whitespace: true }]}
          disabled={readOnly}
        />
      </div>
      <ProFormTextArea
        name="content"
        label={t('mt.neirong')}
        rules={[{ required: true, whitespace: true, message: t('mt.shuruneirong') }]}
        fieldProps={{ maxLength: email ? undefined : 255, showCount: !email, autoSize: { minRows: 4, maxRows: 10 } }}
        disabled={readOnly}
      />
    </Modal>
  )
}
