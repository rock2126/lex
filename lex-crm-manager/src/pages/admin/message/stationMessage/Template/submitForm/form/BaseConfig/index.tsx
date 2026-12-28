import { ProFormCheckbox, ProFormRadio, ProFormSwitch, ProFormTextArea } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Form, type FormInstance } from 'antd'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react'

import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import { getEnum } from '@/constants/enum'
import { getMessageTemplateCode } from '@/services/api/common'

import { PUBLISH_CHANNELS, STATION_SCENE_CATALOG, type StationTemplateCategory } from '../../../../../comp/templateRules'

type TemplateCodeOption = {
  label?: string
  value?: string
  sendType?: { label: string; value: string }[]
}

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: Record<string, unknown>) => void
  initialValues?: MessageTemplate.MessageTemplateListItem
}

export default forwardRef<FormInstance, IProps>(({ style, onFieldsChange, onValuesChange, initialValues }, ref) => {
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [form] = Form.useForm()
  const [categoryFilter, setCategoryFilter] = useState<StationTemplateCategory | 'ALL'>('ALL')

  const code = Form.useWatch('code', form) as string | undefined
  const { data: codeListRes } = useRequest(getMessageTemplateCode)

  const templateCodeOptions = useMemo(() => {
    const serverOptions = (codeListRes?.data || []) as TemplateCodeOption[]
    const map = new Map<string, TemplateCodeOption>()
    for (const item of serverOptions) {
      if (item.value) map.set(item.value, item)
    }
    const filteredCatalog =
      categoryFilter === 'ALL' ? STATION_SCENE_CATALOG : STATION_SCENE_CATALOG.filter((scene) => scene.category === categoryFilter)
    for (const scene of filteredCatalog) {
      if (!map.has(scene.code)) {
        map.set(scene.code, {
          value: scene.code,
          label: isZh ? `${scene.zh} (${scene.code})` : `${scene.en} (${scene.code})`
        })
      }
    }
    return Array.from(map.values())
  }, [codeListRes, categoryFilter, isZh])

  const messageTypeOptions = useMemo(() => {
    const serverTypes = templateCodeOptions.find((item) => item.value === code)?.sendType
    if (serverTypes?.length) return serverTypes
    return getEnum().enumToOptions('MessageType')
  }, [code, templateCodeOptions])

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    form.setFieldsValue({
      publishChannels: ['APP', 'WEB', 'PC'],
      pushPosition: 'MESSAGE_CENTER_ONLY',
      sendSwitch: true,
      ...initialValues
    })
  }, [initialValues, form])

  return (
    <Form
      onValuesChange={(values) => {
        const newValues = { ...formData, ...values }
        setFormData(newValues)
        onValuesChange?.(newValues)
      }}
      onFieldsChange={(changedFields, allFields) => {
        onFieldsChange?.(changedFields, allFields)
      }}
      initialValues={{
        publishChannels: ['APP', 'WEB', 'PC'],
        pushPosition: 'MESSAGE_CENTER_ONLY',
        sendSwitch: true,
        ...initialValues
      }}
      form={form}
      layout="vertical"
      style={style}
    >
      <div className="grid grid-cols-1 gap-5 w-[55%]">
        <ProFormRadio.Group
          name="sceneCategory"
          label={isZh ? '模板类型（27 个系统/交易场景，服务公告暂不支持）' : 'Template Category (27 scenes)'}
          fieldProps={{
            value: categoryFilter,
            onChange: (e) => setCategoryFilter(e.target.value as StationTemplateCategory | 'ALL')
          }}
          options={[
            { label: isZh ? '全部 (27)' : 'All (27)', value: 'ALL' },
            { label: isZh ? '系统消息 (7)' : 'System (7)', value: 'SYSTEM' },
            { label: isZh ? '交易通知 (20)' : 'Trade (20)', value: 'TRADE' },
            { label: isZh ? '服务公告（暂不支持）' : 'Announcement (Unsupported)', value: 'ANNOUNCEMENT', disabled: true }
          ]}
        />
        <ProFormSelect
          label={intl.formatMessage({ id: 'mt.xiaoxichufa' })}
          name="code"
          required
          showSearch
          options={templateCodeOptions}
          fieldProps={{
            onChange: () => {
              form.resetFields(['type'])
            }
          }}
        />
        <ProFormSelect label={intl.formatMessage({ id: 'mt.fasongfangshi' })} name="type" required options={messageTypeOptions} />
        <ProFormCheckbox.Group
          name="publishChannels"
          label={isZh ? '发布渠道' : 'Publish Channels'}
          rules={[{ required: true, message: isZh ? '请至少选择一个发布渠道' : 'Select at least one channel' }]}
          options={PUBLISH_CHANNELS.map((ch) => ({ label: ch, value: ch }))}
        />
        <ProFormRadio.Group
          name="pushPosition"
          label={isZh ? 'APP 推送位置' : 'APP Push Position'}
          rules={[{ required: true, message: isZh ? '请选择推送位置' : 'Select a push position' }]}
          options={[
            {
              label: isZh ? '否（仅消息中心站内信通知）' : 'Message Center Only',
              value: 'MESSAGE_CENTER_ONLY'
            },
            {
              label: isZh ? '是（站内信通知和 APP 推送）' : 'Message Center + APP Push',
              value: 'BOTH'
            },
            {
              label: isZh ? '仅 APP 通知栏推送' : 'APP Notification Only',
              value: 'APP_PUSH_ONLY'
            }
          ]}
        />
        <ProFormTextArea
          fieldProps={{ autoSize: { minRows: 3, maxRows: 6 } }}
          name="remark"
          label={intl.formatMessage({ id: 'mt.mubanmiaoshu' })}
          rules={[
            {
              required: false,
              message: intl.formatMessage({ id: 'mt.shurumubanmiaoshu' })
            }
          ]}
        />
      </div>
      <div className="mb-4 flex items-center gap-x-4 flex-row mt-4">
        <div className="flex items-center gap-x-3">
          <span className="text-primary text-sm">
            <FormattedMessage id="mt.fasongkaiguan" />
          </span>
          <ProFormSwitch name="sendSwitch" initialValue={true} />
        </div>
      </div>
    </Form>
  )
})
