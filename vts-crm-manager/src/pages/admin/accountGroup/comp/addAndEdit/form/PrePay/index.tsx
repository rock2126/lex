import { ProFormSwitch } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Alert, Form, FormInstance, Radio, Select } from 'antd'
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'

import FormInputPresets from '@/components/Admin/Form/FormInputPresets'
import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import { getEnum } from '@/constants/enum'
import { validateMarginCallAndStopOut } from '@/pages/admin/accountGroup/rules'
import { LEVERAGE_RULE_CAP } from '@/pages/admin/symbol/rules'

type PrePayTabProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: Record<string, unknown>) => void
  initialValues?: AccountGroup.AccountGroupPageListItem
}

export default forwardRef<FormInstance, PrePayTabProps>(({ style, onFieldsChange, onValuesChange, initialValues }, ref) => {
  const intl = useIntl()
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [form] = Form.useForm()

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    if (initialValues && Object.keys(initialValues).length > 0) {
      form.setFieldsValue({
        marginLevelMode: initialValues.marginLevelMode || 'PERCENT',
        stopOutFullLocked: initialValues.stopOutFullLocked ?? true,
        enableQphbcfjy: initialValues.enableQphbcfjy ?? true,
        deductCreditOnNegBalance: initialValues.deductCreditOnNegBalance ?? false,
        enableFloatingLeverage: initialValues.enableFloatingLeverage ?? false,
        floatingLeverageTemplate: initialValues.floatingLeverageTemplate || 'NONE',
        addAdvanceCharge: initialValues.addAdvanceCharge ?? 50,
        compelCloseRatio: initialValues.compelCloseRatio ?? 30,
        ...initialValues
      })
    }
  }, [initialValues, form])

  const watchedMarginCall = Form.useWatch('addAdvanceCharge', form)
  const watchedStopOut = Form.useWatch('compelCloseRatio', form)
  const watchedFloatingLeverage = Form.useWatch('enableFloatingLeverage', form)
  const hasOpenPositions = Number(initialValues?.openPositionCount || 0) > 0

  const marginCheck =
    watchedMarginCall !== undefined && watchedStopOut !== undefined
      ? validateMarginCallAndStopOut(watchedMarginCall, watchedStopOut)
      : { valid: true }

  return (
    <Form
      onValuesChange={(_, allValues) => {
        const next = { ...formData, ...allValues }
        setFormData(next)
        onValuesChange?.(next)
      }}
      onFieldsChange={(changedFields, allFields) => {
        onFieldsChange?.(changedFields, allFields)
      }}
      initialValues={initialValues}
      form={form}
      layout="vertical"
      style={style}
    >
      <div className="flex items-start flex-col w-full">
        <div className="flex flex-wrap items-center gap-8 pb-4">
          <div className="flex items-center">
            <ProFormSwitch name="enableIsolated" initialValue={false} />
            <span className="text-primary text-sm pl-3 font-semibold">
              <FormattedMessage id="mt.shifouqiyongzhuncang" />
            </span>
          </div>
          <div className="flex items-center">
            <ProFormSwitch name="enableQphbcfjy" initialValue={true} />
            <span className="text-primary text-sm pl-3 font-semibold">
              负余额保护（触发后写 Correction 备注 Compensation for stop out）
            </span>
          </div>
          <div className="flex items-center">
            <ProFormSwitch name="deductCreditOnNegBalance" initialValue={false} />
            <span className="text-primary text-sm pl-3 font-semibold">触发负余额保护后扣除全部信用金</span>
          </div>
          <div className="flex items-center">
            <ProFormSwitch name="stopOutFullLocked" initialValue={true} />
            <span className="text-primary text-sm pl-3 font-semibold">强平完全锁仓的账户</span>
          </div>
          <div className="flex items-center">
            <ProFormSwitch name="enableFloatingLeverage" initialValue={false} />
            <span className="text-primary text-sm pl-3 font-semibold">启用浮动杠杆（上限 {LEVERAGE_RULE_CAP} 级）</span>
          </div>
        </div>

        {!marginCheck.valid && <Alert type="error" showIcon className="mb-4 w-full" message={marginCheck.error} />}

        <div className="w-full grid grid-cols-2 gap-x-[76px] gap-y-5">
          <ProFormSelect
            name="orderMode"
            required
            disabled={hasOpenPositions}
            label={intl.formatMessage({ id: 'common.type' })}
            options={getEnum().enumToOptions('OrderMode')}
            initialValue="LOCKED_POSITION"
          />

          <ProFormSelect
            name="usableAdvanceCharge"
            label={intl.formatMessage({ id: 'mt.keyongyufukuan' })}
            options={getEnum().enumToOptions('UsableAdvanceCharge')}
            initialValue="NOT_PROFIT_LOSS"
          />

          <Form.Item name="marginLevelMode" label="保证金设置方式" initialValue="PERCENT">
            <Radio.Group
              options={[
                { label: '% 百分比', value: 'PERCENT' },
                { label: '$ 净值', value: 'EQUITY' }
              ]}
            />
          </Form.Item>

          <Form.Item name="floatingLeverageTemplate" label="浮动杠杆模板" initialValue="NONE">
            <Select
              disabled={!watchedFloatingLeverage}
              options={[
                { label: '无模板', value: 'NONE' },
                { label: '夜间浮动杠杆模板', value: 'NIGHT' },
                { label: '假期浮动杠杆模板', value: 'HOLIDAY' },
                { label: '自定义层级模板', value: 'CUSTOM' }
              ]}
            />
          </Form.Item>

          <FormInputPresets
            name="addAdvanceCharge"
            label={`${intl.formatMessage({ id: 'mt.zhunjiayufukuanbili' })}（须 >= 强平比例）`}
            options={[
              { label: '30%', value: 30 },
              { label: '50%', value: 50 },
              { label: '70%', value: 70 },
              { label: '100%', value: 100 }
            ]}
            form={form}
            maxLength={6}
            inputProps={{ max: 10000 }}
            type="number"
            required
            formItemProps={{
              rules: [
                {
                  validator(_rule, value) {
                    const stopOut = form.getFieldValue('compelCloseRatio')
                    const check = validateMarginCallAndStopOut(value, stopOut)
                    return check.valid ? Promise.resolve() : Promise.reject(new Error(check.error))
                  }
                }
              ]
            }}
          />

          <FormInputPresets
            name="compelCloseRatio"
            label={intl.formatMessage({ id: 'mt.qiangzhipingcangbili' })}
            options={[
              { label: '10%', value: 10 },
              { label: '20%', value: 20 },
              { label: '30%', value: 30 },
              { label: '50%', value: 50 },
              { label: '100%', value: 100 }
            ]}
            form={form}
            maxLength={6}
            inputProps={{ max: 10000 }}
            type="number"
            required
            formItemProps={{
              rules: [
                {
                  validator(_rule, value) {
                    const mc = form.getFieldValue('addAdvanceCharge')
                    const check = validateMarginCallAndStopOut(mc, value)
                    return check.valid ? Promise.resolve() : Promise.reject(new Error(check.error))
                  }
                }
              ]
            }}
          />
        </div>
      </div>
    </Form>
  )
})
