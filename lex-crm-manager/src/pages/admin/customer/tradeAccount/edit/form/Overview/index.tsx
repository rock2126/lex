import { FormattedMessage, useIntl } from '@umijs/max'
import { Form, Tag } from 'antd'
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'

import { getEnum } from '@/constants/enum'
import { useStores } from '@/context/mobxProvider'
import { resolveAccountType } from '@/pages/admin/customer/parityUtils'

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: any, allFields: any) => void
  onValuesChange?: (values: any) => void
  initialValues?: Account.AccountPageListItem & {
    clientInfo?: Customer.ListItem
  }
  iconDom?: React.ReactNode
  active?: boolean
}

export default forwardRef(({ style, onFieldsChange, onValuesChange, initialValues, iconDom, active }: IProps, ref) => {
  const intl = useIntl()
  const [formData, setFormData] = useState<any>({})
  const [form] = Form.useForm()
  const { trade } = useStores()
  const { currentAccountInfo } = trade

  useImperativeHandle(ref, () => {
    return form
  })

  // 动态回显表单项值，不能通过initialValues回显
  useEffect(() => {
    form.setFieldsValue(initialValues)
  }, [initialValues])

  const currencyDecimal = initialValues?.currencyDecimal

  // 当前账户占用的保证金 = 逐仓保证金 + 全仓保证金（可用保证金）
  const occupyMargin = Number(initialValues?.margin || 0) + Number(initialValues?.isolatedMargin || 0)

  return (
    <>
      {active && (
        <>
          <Form
            onFinish={async (values) => {
              // console.log('onFinish values', values)
            }}
            onFinishFailed={(errorInfo) => {
              // console.log('onFinishFailed', errorInfo)
            }}
            onValuesChange={async (values) => {
              const newValues = { ...formData, ...values }
              setFormData(newValues)
              onValuesChange?.(newValues)
            }}
            onFieldsChange={(changedFields, allFields) => {
              onFieldsChange?.(changedFields, allFields)
            }}
            initialValues={initialValues}
            form={form}
            layout="vertical"
            style={style}
          >
            <div className="flex items-center justify-between w-full px-[43px] py-[37px]">
              <div className="flex w-[60%] items-start">
                <div className="text-base font-semibold">{iconDom}</div>
                <div className="flex items-start flex-col pl-7 w-full">
                  <div className="text-primary font-semibold text-lg pb-5">
                    <FormattedMessage id="mt.zhanghuxinxi" />
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.zhanghumingcheng" />：{initialValues?.name}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.jiaoyizhanghao" />：{initialValues?.id}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.suoshukehu" />：{initialValues?.userName} #{initialValues?.clientId}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.zhuangtai" />：
                    <FormattedMessage
                      id={
                        initialValues?.status === 'FOLLOW' ? 'mt.gendan' : initialValues?.status === 'ENABLE' ? 'mt.qiyong' : 'mt.jinyong'
                      }
                    />{' '}
                    {(initialValues?.status === 'EXPIRED' || initialValues?.status === 'CLOSED') && (
                      <Tag color={initialValues.status === 'EXPIRED' ? 'orange' : 'red'}>
                        {initialValues.status === 'EXPIRED' ? '已过期' : '已注销'}
                      </Tag>
                    )}
                  </div>
                  {initialValues?.status === 'EXPIRED' && (
                    <div className="text-primary text-sm pb-3">过期时间：{initialValues.expiredTime || '—'}</div>
                  )}
                  {initialValues?.status === 'CLOSED' && (
                    <div className="text-primary text-sm pb-3">
                      注销时间：{initialValues.closedTime || '—'}（原因：{initialValues.closeReason || '—'}）
                    </div>
                  )}
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.beizhu" />：{initialValues?.remark || '-'}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.kaihushijian" />：{initialValues?.createTime}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    最近交易时间：{initialValues?.lastTradeTime || initialValues?.createTime || '—'}
                  </div>
                  <div className="text-primary text-sm">
                    <FormattedMessage id="mt.zuijinfangwen" />：{initialValues?.lastVisitedTime}
                  </div>
                  <div className="text-primary font-semibold text-lg py-5">
                    <FormattedMessage id="mt.zhanghuzubiexinxi" />
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.zhanghuleixing" />：{initialValues ? resolveAccountType(initialValues) : '—'}（
                    {initialValues?.isSimulate ? <FormattedMessage id="mt.moni" /> : <FormattedMessage id="mt.zhenshi" />}）
                  </div>
                  <div className="text-primary text-sm pb-3">
                    账户有效期（随账户组，只读）：
                    {initialValues?.validityDays ? `${initialValues.validityDays} 天` : '不限'}
                    {initialValues?.validityBasis ? ` · 基准：${initialValues.validityBasis}` : ''}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.zubie" />：{initialValues?.groupCode}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.huobidanwei" />：{initialValues?.currencyUnit}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.shifouqiyongzuicang" />：
                    {initialValues?.enableIsolated ? <FormattedMessage id="mt.shi" /> : <FormattedMessage id="mt.fou" />}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.qiangpinghoubuchangfujieyuan" />：
                    {initialValues?.enableQphbcfjy ? <FormattedMessage id="mt.shi" /> : <FormattedMessage id="mt.fou" />}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.cangweileixing" />：{getEnum().Enum.OrderMode[currentAccountInfo?.orderMode as string]?.text}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.keyongyufukuan" />：
                    {getEnum().Enum.UsableAdvanceCharge[currentAccountInfo?.usableAdvanceCharge as string]?.text}
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.zhunjiayufukuanbili" />：{initialValues?.addAdvanceCharge}%
                  </div>
                  <div className="text-primary text-sm pb-3">
                    <FormattedMessage id="mt.qiangzhipingcangbili" />：{initialValues?.compelCloseRatio}%
                  </div>
                </div>
              </div>
            </div>
          </Form>
        </>
      )}
    </>
  )
})
