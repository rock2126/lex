import { ProCard } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Descriptions, Form } from 'antd'
import { forwardRef, useImperativeHandle } from 'react'

import Iconfont from '@/components/Base/Iconfont'
import { formatNum } from '@/utils'

import { useClientLabel, useTagOptions } from '../../../labels'
import { displayName } from '../../../profile'

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: any, allFields: any) => void
  onValuesChange?: (values: any) => void
  initialValues?: Customer.ListItem
}

export default forwardRef(({ style, onFieldsChange, onValuesChange, initialValues }: IProps, ref) => {
  const intl = useIntl()
  const label = useClientLabel()
  const tags = useTagOptions()
  const user = initialValues?.userInfo
  const status = initialValues?.closureId
    ? label('pending')
    : user?.status === 1
    ? intl.formatMessage({ id: 'mt.qiyong' })
    : user?.status === 0
    ? intl.formatMessage({ id: 'mt.jinyong' })
    : '—'
  const [form] = Form.useForm()
  const accountCount = initialValues?.accountCount

  useImperativeHandle(ref, () => {
    return form
  })

  const cardList = [
    {
      title: intl.formatMessage({ id: 'mt.kehukeyong' }),
      unit: 'USD',
      value: accountCount?.availableBalance || 0,
      colSpan: 8
    },
    {
      title: intl.formatMessage({ id: 'mt.zongchengjiaoliang' }),
      unit: <FormattedMessage id="mt.lot" />,
      value: accountCount?.totalTradeVolume,
      colSpan: 8
    },
    {
      title: intl.formatMessage({ id: 'mt.zongyingkui' }),
      unit: 'USD',
      value: accountCount?.totalProfitLoss,
      colSpan: 8
    },
    {
      title: intl.formatMessage({ id: 'mt.zongrujin' }),
      unit: 'USD',
      value: accountCount?.totalDeposit,
      colSpan: 12
    },
    {
      title: intl.formatMessage({ id: 'mt.zongchujin' }),
      unit: 'USD',
      value: accountCount?.totalWithdrawal,
      colSpan: 12
    }
  ]

  return (
    <>
      <Descriptions size="small" column={2} className="mb-4">
        <Descriptions.Item label={label('id')}>{initialValues?.id}</Descriptions.Item>
        <Descriptions.Item label={<FormattedMessage id="mt.xingming" />}>
          {(initialValues && displayName(initialValues)) || '—'}
        </Descriptions.Item>
        <Descriptions.Item label={<FormattedMessage id="common.status" />}>
          {[status, initialValues?.closureDeadline].filter(Boolean).join(' · ')}
        </Descriptions.Item>
        <Descriptions.Item label={label('source')}>{initialValues?.registrationSource || '—'}</Descriptions.Item>
        <Descriptions.Item label={<FormattedMessage id="mt.youxiang" />}>{user?.email || '—'}</Descriptions.Item>
        <Descriptions.Item label={<FormattedMessage id="mt.shouji" />}>{user?.phone || '—'}</Descriptions.Item>
        <Descriptions.Item label={<FormattedMessage id="mt.zhuceshijian" />}>{user?.createTime || '—'}</Descriptions.Item>
        <Descriptions.Item label={label('visit')}>{user?.lastLoginTime || '—'}</Descriptions.Item>
        <Descriptions.Item label={label('ip')}>
          {[user?.lastLoginIp, user?.lastLoginAddress].filter(Boolean).join(' · ') || '—'}
        </Descriptions.Item>
        <Descriptions.Item label={label('tags')}>
          {initialValues?.profile?.tags?.map((tag) => tags.find((item) => item.value === tag)?.label || tag).join(', ') || '—'}
        </Descriptions.Item>
      </Descriptions>
      <ProCard ghost gutter={[12, 12]} wrap>
        {cardList.map((item, idx) => (
          <ProCard
            key={idx}
            colSpan={item.colSpan}
            bordered
            bodyStyle={{ height: 130 }}
            title={
              <div className="flex items-center">
                <Iconfont name="shuju" width={28} height={28} />
                <span className="text-primary text-base font-semibold pl-1">{item.title}</span>
              </div>
            }
            layout="center"
            direction="column"
          >
            <div className="text-primary !font-dingpro-medium text-[32px]">{formatNum(item.value, { precision: 2 })}</div>
            <div className="text-secondary text-sm pt-2">{item.unit}</div>
          </ProCard>
        ))}
      </ProCard>
    </>
  )
})
