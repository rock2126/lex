import { FormattedMessage, useIntl, useModel } from '@umijs/max'
import { Form, Input, message as antdMessage, Popconfirm, Select, Space, Tag } from 'antd'
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'

import PasswordCheckFormItem from '@/components/Admin/Form/PasswordCheckFormItem'
import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import FormText from '@/components/Admin/Form/ProFormText'
import Modal from '@/components/Admin/Modal'
import Button from '@/components/Base/Button'
import StoredImage from '@/components/Base/StoredImage'
import { getEnum } from '@/constants/enum'
import { getEnv } from '@/env'
import { getClientGroupList } from '@/services/api/crm/clientGroup'
import { approveKycAuth, getKycAuthList } from '@/services/api/crm/kycAuth'
import { resetMchGoogle } from '@/services/api/crm/manager'
import { message } from '@/utils/message'

import { useClientLabel, useTagOptions, useTypes } from '../../../labels'
import { displayName } from '../../../profile'

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: any, allFields: any) => void
  onValuesChange?: (values: any) => void
  initialValues?: Customer.ListItem
  draft?: Customer.AddOrUpdateParams
}

export default forwardRef(({ style, onFieldsChange, onValuesChange, initialValues, draft }: IProps, ref) => {
  const intl = useIntl()
  const text = (id: string) => intl.formatMessage({ id })
  const label = useClientLabel()
  const types = useTypes()
  const tags = useTagOptions()
  const { list } = useModel('areaList')
  const { initialState } = useModel('@@initialState')
  const user = initialValues?.userInfo
  const [bound, setBound] = useState(user?.googleStatus === 1)
  useEffect(() => {
    setBound(user?.googleStatus === 1)
  }, [user?.googleStatus])
  const canUnlink =
    initialState?.currentUser?.role_name?.split(',').includes('administrator') && initialState?.currentUser?.user_id !== initialValues?.id
  const countries = list.map((item) => ({
    value: item.abbr,
    label: intl.locale === 'zh-CN' ? item.nameCn : intl.locale === 'zh-TW' ? item.nameTw : item.nameEn
  }))
  const ENV = getEnv()
  const [formData, setFormData] = useState<any>({})
  const [form] = Form.useForm()
  const selectedClientType = Form.useWatch('clientType', form) || initialValues?.clientType || 'PERSONAL'
  const [approveInfo, setApproveInfo] = useState({} as KycAuth.ListItem)
  const id = initialValues?.id
  const isEdit = !!id

  useImperativeHandle(ref, () => {
    return form
  })

  const authImgsUrl = approveInfo.authImgsUrl?.split(',') || []

  useEffect(() => {
    if (!isEdit) {
      if (draft) form.setFieldsValue(draft)
      return
    }
    form.setFieldsValue({
      ...user,
      sex: user?.sex === 1 || user?.sex === 2 ? user.sex : undefined,
      language: user?.language || undefined,
      realName: user?.realName || displayName(initialValues),
      birthday: user?.birthday?.slice(0, 10),
      address: initialValues.address,
      country: initialValues.country,
      clientGroupId: initialValues.clientGroupId,
      clientType: initialValues.clientType || 'PERSONAL',
      remark: initialValues.remark,
      profile: { ...initialValues.profile, preferredContact: initialValues.profile?.preferredContact || undefined }
    })
  }, [form, initialValues, isEdit, user, draft])

  useEffect(() => {
    const { firstName, lastName, identificationType, identificationCode, remark } = approveInfo
    form.setFieldsValue({ firstName, lastName, identificationType, identificationCode, approveRemark: remark })
  }, [form, approveInfo])

  useEffect(() => {
    if (id) {
      getKeyAuthInfo()
    }
  }, [id])

  // 获取kyc审核信息
  const getKeyAuthInfo = async () => {
    const res = await getKycAuthList({ clientId: id })
    if (res.success) {
      const data = (res.data?.records?.[0] || {}) as KycAuth.ListItem
      setApproveInfo(data)
    }
  }

  const handleApprove = async (status: API.ApproveStatus) => {
    const remark = form.getFieldValue('approveRemark')
    if (!remark) {
      return message.info(intl.formatMessage({ id: 'mt.qingtianxiebeizhu' }))
    }
    let res = await approveKycAuth({ status, id: approveInfo.id as number, remark })
    if (res.success) {
      // 刷新详情接口
      getKeyAuthInfo()
      message.info(intl.formatMessage({ id: 'common.opSuccess' }))
    }
  }

  const imgDomain = ENV.imgDomain

  return (
    <>
      <Form
        onValuesChange={async (values) => {
          const newValues = { ...formData, ...values }
          setFormData(newValues)
          onValuesChange?.(newValues)
        }}
        onFieldsChange={(changedFields, allFields) => {
          onFieldsChange?.(changedFields, allFields)
        }}
        initialValues={{ clientType: 'PERSONAL', profile: { preferredContact: 'NONE', tags: [] } }}
        form={form}
        layout="vertical"
        style={style}
      >
        <div className="w-full grid grid-cols-2 gap-5 my-5">
          <ProFormSelect
            name="clientGroupId"
            required
            label={intl.formatMessage({ id: 'mt.clientGroupName' })}
            request={async () => {
              const res = await getClientGroupList({ current: 1, size: 999 })
              return (res?.data?.records || []).map((item) => {
                return {
                  ...item,
                  label: item.groupName,
                  value: item.id
                }
              })
            }}
          />
          <Form.Item name="clientType" label={label('type')}>
            <Select
              options={[
                { value: 'PERSONAL', label: types.PERSONAL },
                { value: 'ORGANIZATION', label: types.ORGANIZATION },
                { value: 'FUND', label: types.FUND }
              ]}
            />
          </Form.Item>
          <Form.Item
            name="realName"
            label={text('mt.xingming')}
            rules={[{ required: !initialValues?.isKycAuth, whitespace: true }, { pattern: /^[^\p{C}]{1,64}$/u }]}
          >
            <Input maxLength={64} disabled={initialValues?.isKycAuth} />
          </Form.Item>
          <Form.Item name="name" label={text('mt.nicheng')} rules={[{ pattern: /^[^\p{C}]{1,20}$/u }]}>
            <Input maxLength={20} />
          </Form.Item>
          <Form.Item
            name="email"
            label={text('mt.youxiang')}
            rules={[
              { required: !isEdit || !!user?.email },
              {
                validator: (_, value?: string) =>
                  !value ||
                  value === user?.email ||
                  (value.length >= 6 && value.length <= 45 && /^[^@*\s]+@[^@*\s]+[.][^@*\s]+$/.test(value))
                    ? Promise.resolve()
                    : Promise.reject(text('mt.youxianggeshibuzhengque'))
              }
            ]}
          >
            <Input maxLength={45} autoComplete="off" />
          </Form.Item>
          <Form.Item label={text('mt.shouji')}>
            <Space.Compact block>
              <Form.Item
                name="phoneAreaCode"
                noStyle
                dependencies={['phone']}
                rules={[
                  {
                    validator: (_, value?: string) => {
                      const phone = form.getFieldValue('phone')
                      if (phone === user?.phone && phone && value !== user?.phoneAreaCode) return Promise.reject(label('mask'))
                      return !phone || phone === user?.phone || /^[+][0-9]{1,4}$/.test(value || '')
                        ? Promise.resolve()
                        : Promise.reject(text('mt.qingxuanzequhao'))
                    }
                  }
                ]}
              >
                <Select
                  showSearch
                  placeholder={text('mt.quhao')}
                  style={{ width: 115 }}
                  options={Array.from(new Set(list.map((v) => v.areaCode).filter((code) => /^[1-9][0-9]{0,3}$/.test(code)))).map(
                    (code) => ({ value: '+' + code })
                  )}
                />
              </Form.Item>
              <Form.Item
                name="phone"
                noStyle
                rules={[
                  { required: !!user?.phone },
                  {
                    validator: (_, value?: string) =>
                      !value || value === user?.phone || /^[0-9]{7,15}$/.test(value)
                        ? Promise.resolve()
                        : Promise.reject(text('mt.shoujihaobuzhengque'))
                  }
                ]}
              >
                <Input maxLength={15} autoComplete="off" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item name="birthday" label={label('birthday')}>
            <Input type="date" />
          </Form.Item>
          <Form.Item name="sex" label={label('sex')}>
            <Select
              options={[
                { value: 1, label: label('male') },
                { value: 2, label: label('female') }
              ]}
            />
          </Form.Item>
          <Form.Item name="country" label={text('mt.guojia')}>
            <Select options={countries} showSearch optionFilterProp="label" />
          </Form.Item>
          <Form.Item name="language" label={text('mt.yuyan')}>
            <Select
              options={[
                { value: 'zh-CN', label: '简体中文' },
                { value: 'zh-TW', label: '繁體中文' },
                { value: 'en-US', label: 'English' },
                { value: 'ar', label: 'العربية' }
              ]}
            />
          </Form.Item>
          <Form.Item name={['profile', 'preferredContact']} label={label('contact')}>
            <Select
              options={[
                { value: 'NONE', label: label('none') },
                { value: 'PHONE', label: text('mt.shouji') },
                { value: 'EMAIL', label: text('mt.youxiang') },
                { value: 'SMS', label: label('sms') },
                { value: 'IM', label: label('im') },
                { value: 'WECHAT', label: label('wechat') }
              ]}
            />
          </Form.Item>
          <Form.Item name={['profile', 'wechat']} label={label('wechat')}>
            <Input maxLength={64} />
          </Form.Item>
          <Form.Item
            name={['profile', 'tags']}
            label={label('tags')}
            rules={[{ type: 'array', max: 32, defaultField: { type: 'string', max: 64, whitespace: true } }]}
          >
            <Select mode="tags" options={tags} tokenSeparators={[',', '，']} allowClear maxCount={32} />
          </Form.Item>
          <Form.Item name="address" label={text('mt.dizhi')}>
            <Input maxLength={256} />
          </Form.Item>
          <Form.Item name="remark" label={text('common.remark')}>
            <Input.TextArea maxLength={255} showCount />
          </Form.Item>
          {selectedClientType !== 'PERSONAL' && (
            <>
              <Form.Item name={['profile', 'companyName']} label={label('companyName')}>
                <Input maxLength={128} />
              </Form.Item>
              <Form.Item name={['profile', 'licenseNumber']} label={label('licenseNumber')}>
                <Input maxLength={64} />
              </Form.Item>
              <Form.Item name={['profile', 'vatId']} label={label('vatId')}>
                <Input maxLength={64} />
              </Form.Item>
              <Form.Item name={['profile', 'emirLei']} label={label('emirLei')}>
                <Input maxLength={64} />
              </Form.Item>
            </>
          )}
          <Form.Item label={label('thirdPartyBindings')}>
            <Space wrap>
              {(
                [
                  ['Google', initialValues?.profile?.thirdPartyBindings?.google],
                  ['Facebook', initialValues?.profile?.thirdPartyBindings?.facebook],
                  ['Apple ID', initialValues?.profile?.thirdPartyBindings?.appleId],
                  ['Fastbull', initialValues?.profile?.thirdPartyBindings?.fastbull],
                  [label('wechat'), initialValues?.profile?.thirdPartyBindings?.wechat || initialValues?.profile?.wechat]
                ] as const
              ).map(([provider, handle]) => (
                <Tag key={provider} color={handle ? 'blue' : 'default'}>
                  {provider}: {handle || label('unbound')}
                </Tag>
              ))}
            </Space>
          </Form.Item>
          {isEdit && (
            <Form.Item label={label('auth')}>
              <Space>
                <Tag color={bound ? 'green' : 'default'}>{bound ? label('bound') : label('unbound')}</Tag>
                {bound && canUnlink && (
                  <Popconfirm
                    title={text('mt.querenjiechubangdingma')}
                    onConfirm={async () => {
                      const result = await resetMchGoogle({ userId: id })
                      if (result.success && result.data) {
                        setBound(false)
                        message.info(text('common.opSuccess'))
                      } else {
                        antdMessage.error(result?.msg || text('common.opFailed'))
                      }
                    }}
                  >
                    <a>{label('unlink')}</a>
                  </Popconfirm>
                )}
              </Space>
            </Form.Item>
          )}
        </div>
        {isEdit ? (
          <PasswordCheckFormItem showAction form={form} userId={id} />
        ) : (
          <>
            <Form.Item
              name="password"
              label={text('mt.zhanghaomima')}
              rules={[
                {
                  required: true,
                  pattern: /^(?=.*[0-9])(?=.*[A-Z])(?=.*[a-z])(?=.*[\W_])[!-~]{8,16}$/,
                  message: text('mt.pleaseInputPwdPlaceholder')
                }
              ]}
            >
              <Input.Password autoComplete="new-password" maxLength={16} />
            </Form.Item>
            <Button onClick={() => form.resetFields()}>{label('reset')}</Button>
          </>
        )}

        {isEdit && approveInfo.id && (
          <div>
            <div className="pt-8 pb-5 flex items-center">
              <span className="text-primary font-semibold text-base">
                <FormattedMessage id="mt.shenfenxinxi" />
              </span>
              <span className="text-secondary text-sm ml-6">
                <FormattedMessage id="common.status" />：{getEnum().Enum.ApproveStatus[approveInfo.status!]?.text}
              </span>
              {approveInfo.status === 'DISALLOW' && (
                <span className="text-red text-sm ml-2">
                  <FormattedMessage id="mt.shenheshibai" />
                </span>
              )}
            </div>
            {approveInfo.status === 'DISALLOW' && (
              <div className="text-red text-sm break-all pb-3">
                <FormattedMessage id="mt.shibaiyuanyin" />：{approveInfo.remark}
              </div>
            )}
            <div className="text-secondary text-sm pb-4">
              <FormattedMessage id="mt.zhuceshijian" />：{approveInfo?.createdTime}
            </div>
            <div className="w-full grid grid-cols-3 gap-x-4 mb-5">
              <ProFormSelect
                name="identificationType"
                label={intl.formatMessage({ id: 'mt.zhengjianleixing' })}
                options={getEnum().enumToOptions('IdentificationType')}
                disabled
              />
              <FormText name="lastName" disabled label={intl.formatMessage({ id: 'mt.xing' })} />
              <FormText name="firstName" disabled label={intl.formatMessage({ id: 'mt.ming' })} />
            </div>
            <div className="w-full flex items-center gap-x-4 mb-5">
              <FormText name="identificationCode" disabled width={320} label={intl.formatMessage({ id: 'mt.zhengjianhao' })} />
              <FormText
                name="approveRemark"
                formItemProps={{ style: { flex: 1 } }}
                label={intl.formatMessage({ id: 'mt.beizhu' })}
                initialValue={approveInfo.remark}
                disabled={approveInfo.status !== 'TODO'}
              />
            </div>
            <div className="flex items-center justify-between mt-4">
              <div className="flex items-center overflow-x-auto flex-1">
                {authImgsUrl.map((item, idx) => {
                  return (
                    <Modal
                      title={<FormattedMessage id="mt.yulantupian" />}
                      trigger={
                        <div className="mr-2 cursor-pointer" key={idx}>
                          <StoredImage src={`${imgDomain.replace(/\/$/, '')}/${item}`} width={196} height={124} />
                        </div>
                      }
                      key={idx}
                      width={540}
                      footer={null}
                      maskClosable
                    >
                      <StoredImage src={`${imgDomain.replace(/\/$/, '')}/${item}`} className="w-full h-full rounded-xl" />
                    </Modal>
                  )
                })}
              </div>
              {approveInfo.status === 'TODO' && (
                <div className="flex justify-center flex-col pl-10 gap-y-3 group">
                  <Button
                    className="!text-white !bg-green-700 !w-[150px] !h-10 !border-none group-hover:!text-white"
                    onClick={() => {
                      handleApprove('SUCCESS')
                    }}
                    type="primary"
                  >
                    <FormattedMessage id="mt.shenhetongguo" />
                  </Button>
                  <Button
                    className="!text-white !bg-red-700 !w-[150px] !h-10 !border-none group-hover:!text-white"
                    onClick={() => {
                      handleApprove('DISALLOW')
                    }}
                    type="primary"
                  >
                    <FormattedMessage id="mt.shenhejujue" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Form>
    </>
  )
})
