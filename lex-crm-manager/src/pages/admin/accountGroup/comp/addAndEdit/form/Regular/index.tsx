import { ProFormSwitch } from '@ant-design/pro-components'
import { FormattedMessage, useIntl, useLocation, useSearchParams } from '@umijs/max'
import { Alert, DatePicker, Form, FormInstance, Input, InputNumber, Radio, Select, Tag } from 'antd'
import dayjs from 'dayjs'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react'

import ProFormDigit from '@/components/Admin/Form/ProFormDigit'
import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import ProFormText from '@/components/Admin/Form/ProFormText'
import { getEnum } from '@/constants/enum'
import {
  ACCOUNT_GROUP_ROOTS,
  AccountGroupRootType,
  ALL_CURRENCIES,
  isAccountGroupRoot,
  isCentCurrency,
  validateAccountGroupExpiry
} from '@/pages/admin/accountGroup/rules'

type RegularTabProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: Record<string, unknown>) => void
  initialValues?: AccountGroup.AccountGroupPageListItem
}

const LEVERAGE_OPTIONS = [1, 10, 20, 30, 50, 100, 200, 300, 400, 500, 1000, 2000, 3000, 5000].map((v) => ({
  label: `1:${v}`,
  value: v
}))

const EXPIRY_PRESET_OPTIONS = [
  { label: '不限 (0)', value: 0 },
  { label: '30 天', value: 30 },
  { label: '60 天', value: 60 },
  { label: '90 天', value: 90 },
  { label: '180 天', value: 180 }
]

export default forwardRef<FormInstance, RegularTabProps>(({ style, onFieldsChange, onValuesChange, initialValues }, ref) => {
  const intl = useIntl()
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [form] = Form.useForm()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()

  const defaultRoot: AccountGroupRootType = useMemo(() => {
    const qRoot = searchParams.get('rootType')
    if (isAccountGroupRoot(qRoot)) return qRoot
    return pathname.indexOf('account-group/demo') !== -1 ? 'Demo' : 'Real'
  }, [pathname, searchParams])

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    if (initialValues && Object.keys(initialValues).length > 0) {
      form.setFieldsValue({
        rootType: initialValues.rootType || (initialValues.isSimulate ? 'Demo' : defaultRoot),
        currencyUnit: initialValues.currencyUnit || 'USD',
        currencyDecimal: initialValues.currencyDecimal ?? 2,
        feeMode: initialValues.feeMode || (initialValues.enableHoldingFee ? 'HOLDING' : 'SWAP'),
        expiryDays: initialValues.expiryDays ?? 0,
        expiryBasis: initialValues.expiryBasis || 'LAST_ACCESS',
        defaultLeverage: initialValues.defaultLeverage ?? 500,
        autoConsiderHoliday: initialValues.autoConsiderHoliday ?? true,
        ...initialValues
      })
      setFormData((prev) => ({ ...prev, ...initialValues }))
    } else {
      form.setFieldsValue({
        rootType: defaultRoot,
        currencyUnit: 'USD',
        currencyDecimal: 2,
        feeMode: 'SWAP',
        expiryDays: 0,
        expiryBasis: 'LAST_ACCESS',
        defaultLeverage: 500,
        autoConsiderHoliday: true
      })
    }
  }, [initialValues, defaultRoot, form])

  const watchedRootType = Form.useWatch('rootType', form) || defaultRoot
  const hasLegacyRoot = !!initialValues?.rootType && !isAccountGroupRoot(initialValues.rootType)
  const watchedCurrency = (Form.useWatch('currencyUnit', form) || 'USD') as string
  const watchedFeeMode = (Form.useWatch('feeMode', form) || 'SWAP') as 'SWAP' | 'HOLDING' | 'NONE'
  const watchedBookType = Form.useWatch('bookType', form) as string | undefined
  const isDemoAccount = watchedRootType === 'Demo'
  const isContestAccount = watchedRootType === 'Contest'
  const hasExistingAccounts = Number(initialValues?.accountCount || 0) > 0

  const currencyOptions = useMemo(
    () =>
      ALL_CURRENCIES.map((c) => ({
        label: c.isCent ? `${c.label} [分币]` : c.label,
        value: c.code
      })),
    []
  )

  return (
    <Form
      onValuesChange={(_, allValues) => {
        const next = {
          ...formData,
          ...allValues,
          enableHoldingFee: allValues.feeMode === 'HOLDING'
        }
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
            <ProFormSwitch name="enableConnect" initialValue={true} />
            <span className="text-primary text-sm pl-3 font-semibold">
              <FormattedMessage id="mt.qiyonglianjie" />
            </span>
          </div>
          <div className="flex items-center">
            <ProFormSwitch name="enableTrade" initialValue={true} />
            <span className="text-primary text-sm pl-3 font-semibold">
              <FormattedMessage id="mt.qiyongjiaoyi" />
            </span>
          </div>
          <div className="flex items-center">
            <ProFormSwitch name="autoConsiderHoliday" initialValue={true} />
            <span className="text-primary text-sm pl-3 font-semibold">自动考虑假期</span>
          </div>
          <div className="flex items-center">
            <ProFormSwitch name="riskWarningOnConnect" initialValue={false} />
            <span className="text-primary text-sm pl-3 font-semibold">连接后展示风险警告窗口</span>
          </div>
        </div>

        <div className="w-full grid grid-cols-2 gap-x-[76px] gap-y-5">
          <Form.Item name="rootType" label="账户组类型" required initialValue={defaultRoot}>
            <Select
              disabled={hasExistingAccounts || hasLegacyRoot}
              options={ACCOUNT_GROUP_ROOTS.map((root) => ({ label: root, value: root }))}
            />
          </Form.Item>

          <ProFormText
            autoFocus
            required
            name="groupCode"
            label={intl.formatMessage({ id: 'mt.zubie' })}
            maxLength={64}
            rules={[
              {
                required: true,
                validator(_rule, value) {
                  if (!value) {
                    return Promise.reject(intl.formatMessage({ id: 'mt.qingshuruzubie' }))
                  }
                  if (/[!\\?,*]/.test(String(value))) {
                    return Promise.reject(new Error('组名称不支持 !\\?,* 特殊字符'))
                  }
                  return Promise.resolve()
                }
              }
            ]}
          />

          <ProFormText maxLength={64} name="groupName" label={intl.formatMessage({ id: 'mt.mingcheng' })} />

          <Form.Item
            name="currencyUnit"
            label={
              <span>
                {intl.formatMessage({ id: 'mt.huobidanwei' })}（支持 134 标准货币 + 6 种分币）
                {isCentCurrency(watchedCurrency) && (
                  <Tag color="gold" className="ml-2">
                    分币 1:100
                  </Tag>
                )}
              </span>
            }
            required
            extra={hasExistingAccounts ? '组内已有交易账户，不可修改存款货币' : undefined}
          >
            <Select showSearch disabled={hasExistingAccounts} options={currencyOptions} optionFilterProp="label" />
          </Form.Item>

          <Form.Item name="currencyDecimal" label={intl.formatMessage({ id: 'mt.xiaoshudian' })} required initialValue={2}>
            <Select options={Array.from({ length: 9 }, (_, v) => ({ label: String(v), value: v }))} />
          </Form.Item>

          <Form.Item name="defaultLeverage" label="默认杠杆 (1:1 ~ 1:5000)" initialValue={500}>
            <Select options={LEVERAGE_OPTIONS} />
          </Form.Item>

          {!isDemoAccount && (
            <ProFormSelect
              name="fundTransfer"
              required
              label={intl.formatMessage({ id: 'mt.zijinhuazhuan' })}
              options={getEnum().enumToOptions('FundTransfer')}
            />
          )}

          <ProFormSelect
            name="usableHistory"
            label={intl.formatMessage({ id: 'mt.keyonglishi' })}
            options={[
              { label: <FormattedMessage id="mt.wuxianzhi" />, value: '0' },
              { label: <FormattedMessage id="mt.yigeyue" />, value: '1' },
              { label: <FormattedMessage id="mt.sangeyue" />, value: '3' },
              { label: <FormattedMessage id="mt.liugeyue" />, value: '6' },
              { label: <FormattedMessage id="mt.yinian" />, value: '12' }
            ]}
            initialValue="3"
          />

          {isDemoAccount && <ProFormDigit required name="defaultDeposit" label={intl.formatMessage({ id: 'mt.morenrujin' })} />}

          <Form.Item
            name="feeMode"
            label="费用模式（隔夜利息与持仓费互斥）"
            initialValue="SWAP"
            extra={watchedFeeMode === 'HOLDING' ? '选择收取持仓费时将不收取隔夜利息' : undefined}
          >
            <Radio.Group
              options={[
                { label: '收取隔夜利息 (Swap)', value: 'SWAP' },
                { label: '收取持仓费 (Holding)', value: 'HOLDING' },
                { label: '都不收', value: 'NONE' }
              ]}
            />
          </Form.Item>

          <Form.Item name="enableHoldingFee" hidden>
            <Input />
          </Form.Item>

          <Form.Item
            name="expiryDays"
            label="账户有效期（天，0=不限）"
            initialValue={0}
            rules={[
              {
                validator(_rule, value) {
                  const check = validateAccountGroupExpiry({
                    rootType: watchedRootType === 'Contest' ? 'Real' : watchedRootType,
                    expiryDays: value,
                    expiryBasis: form.getFieldValue('expiryBasis')
                  })
                  return check.valid ? Promise.resolve() : Promise.reject(new Error(check.error))
                }
              }
            ]}
          >
            <div className="flex gap-2">
              <InputNumber
                className="flex-1"
                min={0}
                precision={0}
                value={form.getFieldValue('expiryDays')}
                onChange={(val) => form.setFieldValue('expiryDays', val ?? 0)}
              />
              <Select
                style={{ width: 130 }}
                placeholder="快速选择"
                options={EXPIRY_PRESET_OPTIONS}
                onChange={(val: number) => form.setFieldValue('expiryDays', val)}
              />
            </div>
          </Form.Item>

          <Form.Item name="expiryBasis" label="账户有效期判断基准" initialValue="LAST_ACCESS">
            <Select
              options={[
                { label: '按最近访问时间（默认）', value: 'LAST_ACCESS' },
                { label: '按注册时间', value: 'REGISTER' },
                { label: '按最后交易时间', value: 'LAST_TRADE' }
              ]}
            />
          </Form.Item>

          {isContestAccount && (
            <div className="col-span-2 p-4 rounded-xl border border-amber-200 bg-amber-50/40">
              <Alert
                type="warning"
                showIcon
                className="mb-3"
                message="Contest 比赛账户组倒计时：比赛结束后系统将自动强平持仓、撤销挂单并禁止交易（仅可登录查历史）。"
              />
              <div className="grid grid-cols-2 gap-6">
                <Form.Item
                  name="contestStartTime"
                  label="比赛开始时间"
                  required
                  getValueProps={(v: string | undefined) => ({ value: v ? dayjs(v) : undefined })}
                  normalize={(v: dayjs.Dayjs | null) => (v ? v.toISOString() : undefined)}
                  rules={[{ required: true, message: '请选择比赛开始时间' }]}
                >
                  <DatePicker showTime className="w-full" />
                </Form.Item>
                <Form.Item
                  name="contestEndTime"
                  label="比赛结束时间"
                  required
                  getValueProps={(v: string | undefined) => ({ value: v ? dayjs(v) : undefined })}
                  normalize={(v: dayjs.Dayjs | null) => (v ? v.toISOString() : undefined)}
                  rules={[
                    { required: true, message: '请选择比赛结束时间' },
                    {
                      validator(_rule, value) {
                        const start = form.getFieldValue('contestStartTime')
                        if (!start || !value) return Promise.resolve()
                        const check = validateAccountGroupExpiry({
                          rootType: 'Contest',
                          contestStartTime: String(start),
                          contestEndTime: String(value)
                        })
                        return check.valid ? Promise.resolve() : Promise.reject(new Error(check.error))
                      }
                    }
                  ]}
                >
                  <DatePicker showTime className="w-full" />
                </Form.Item>
              </div>
            </div>
          )}

          <Form.Item name="maxPositionCount" label="最大持仓数量（0 表示不限）" initialValue={100}>
            <InputNumber className="w-full" min={0} precision={0} />
          </Form.Item>
          <Form.Item name="maxPendingCount" label="最大挂单数量（0 表示不限）" initialValue={100}>
            <InputNumber className="w-full" min={0} precision={0} />
          </Form.Item>

          <ProFormText name="remark" label={intl.formatMessage({ id: 'mt.beizhu' })} />

          <ProFormSelect
            name="bookType"
            label="Book 类型"
            options={[
              { label: 'B-Book', value: 'B_BOOK' },
              { label: 'A-Book', value: 'A_BOOK' }
            ]}
            initialValue="B_BOOK"
          />
          {(watchedBookType || formData.bookType) === 'A_BOOK' && (
            <ProFormText name="hedgeSourceCode" label="对冲接入" placeholder="如：oz1 / pxm1" />
          )}
        </div>
      </div>
    </Form>
  )
})
