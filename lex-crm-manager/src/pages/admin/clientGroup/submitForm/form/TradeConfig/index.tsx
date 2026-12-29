import { FormattedMessage, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Form } from 'antd'
import { forwardRef, useEffect, useImperativeHandle } from 'react'

import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import { getOpeningGroups } from '@/services/api/tradeCore/openAccountSetting'

import { type GroupSelection, hasGroup, selectedGroups } from '../../groups'

type IProps = {
  initialValues: ClientGroup.ListItem
  onRealChange: (hasReal: boolean) => void
}

export default forwardRef(({ initialValues, onRealChange }: IProps, ref) => {
  const intl = useIntl()
  const [form] = Form.useForm<GroupSelection>()
  const { data } = useRequest(getOpeningGroups)
  const options = (data?.data || []).map((group) => ({
    label: group.groupName,
    value: group.id,
    isSimulate: group.isSimulate,
    disabled: !group.enabled
  }))

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    if (!data?.success) return
    const selection = selectedGroups(initialValues.accountGroupId || '', data.data)
    form.setFieldsValue(selection)
    onRealChange(selection.realAccountGroupId.length > 0)
  }, [form, data, initialValues, onRealChange])

  return (
    <Form form={form} layout="vertical" onValuesChange={(_, values) => onRealChange(Boolean(values.realAccountGroupId?.length))}>
      <div className="w-full">
        <div className="mb-8">
          <div className="text-lg font-semibold mb-4">
            <FormattedMessage id="mt.zhenshijiaoyi" />
          </div>
          <ProFormSelect
            name="realAccountGroupId"
            mode="multiple"
            options={options.filter((group) => !group.isSimulate)}
            fieldProps={{
              maxTagCount: 'responsive'
            }}
            label={intl.formatMessage({ id: 'mt.zhenshijiaoyitips' })}
            placeholder={intl.formatMessage({ id: 'mt.qingxuanzezhenshijiaoyi' })}
            dependencies={['demoAccountGroupId']}
            rules={[
              {
                validator: async () => {
                  if (!hasGroup(form.getFieldsValue())) throw new Error(intl.formatMessage({ id: 'mt.selectTradingGroup' }))
                }
              }
            ]}
          />
        </div>
        <div>
          <div className="text-lg font-semibold mb-4">
            <FormattedMessage id="mt.monijiaoyi" />
          </div>
          <ProFormSelect
            name="demoAccountGroupId"
            mode="multiple"
            options={options.filter((group) => group.isSimulate)}
            fieldProps={{
              maxTagCount: 'responsive'
            }}
            label={intl.formatMessage({ id: 'mt.monijiaoyitips' })}
            placeholder={intl.formatMessage({ id: 'mt.qingxuanzemonijiaoyi' })}
          />
        </div>
      </div>
    </Form>
  )
})
