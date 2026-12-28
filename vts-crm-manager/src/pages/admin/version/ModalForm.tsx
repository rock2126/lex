import { ProFormSwitch, ProFormTextArea, ProFormTreeSelect } from '@ant-design/pro-components'
import { FormattedMessage, getLocale, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Alert, DatePicker, Form, message as antdMessage, Radio, Space, TreeSelect } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from 'react'

import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import ProFormText from '@/components/Admin/Form/ProFormText'
import Modal from '@/components/Admin/ModalForm'
import SelectSuffixIcon from '@/components/Base/SelectSuffixIcon'
import { getEnum } from '@/constants/enum'
import { addVersion, getVersionRegionList, updateVersion } from '@/services/api/version'
import { message } from '@/utils/message'

import { isVersionFieldEditable, validateScheduledPushTime, type VersionPushMode } from './model'

export type VersionModalRef = {
  show: () => void
  close: () => void
}

type IProps = {
  trigger?: JSX.Element
  info?: Version.VersionItem
  reload?: () => void
  onClose?: () => void
}

type VersionFormValues = {
  name?: string
  platform?: string
  versionNumber?: string
  channelNumber?: string
  device?: Version.Device
  status?: Version.Status
  downloadUrl?: string
  blockedRegions?: string[]
  abControl?: boolean
  updateContent?: string
  remark?: string
  pushMode?: VersionPushMode
  pushTime?: Dayjs | null
}

const COPY = {
  'zh-CN': {
    forceWarning:
      '强制更新提醒：客户端弹窗将不提供关闭按钮，用户必须升级后才可继续使用 App；且旧版本与最新版本之间若存在任意强制更新版本，也会触发强制更新。',
    pushModeLabel: '推送方式',
    immediate: '立即推送',
    scheduled: '定时推送',
    scheduledTimeLabel: '定时推送时间（须晚于当前时间）',
    pushedLockHint: '当前版本为【已推送】状态：设备类型与推送时间不可修改，仅允许修改版本号、下载链接与更新说明。'
  },
  'zh-TW': {
    forceWarning:
      '強制更新提醒：用戶端彈窗將不提供關閉按鈕，用戶必須升級後方可繼續使用 App；且舊版本與最新版本之間若存在任意強制更新版本，也會觸發強制更新。',
    pushModeLabel: '推送方式',
    immediate: '立即推送',
    scheduled: '定時推送',
    scheduledTimeLabel: '定時推送時間（須晚於目前時間）',
    pushedLockHint: '目前版本為【已推送】狀態：裝置類型與推送時間不可修改，僅允許修改版本號、下載連結與更新說明。'
  },
  'en-US': {
    forceWarning:
      'Force Update Notice: The client upgrade modal has no close button; users must upgrade to continue. Any mandatory version between current and latest also triggers a forced upgrade.',
    pushModeLabel: 'Push Mode',
    immediate: 'Push Now',
    scheduled: 'Scheduled Push',
    scheduledTimeLabel: 'Scheduled Push Time (must be in the future)',
    pushedLockHint: 'Version is already Pushed: device and push time are locked; version number, download URL, and notes remain editable.'
  }
} as const

const ModalForm = forwardRef<VersionModalRef, IProps>(({ trigger, info, reload, onClose }, ref) => {
  const intl = useIntl()
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const [form] = Form.useForm<VersionFormValues>()
  const [open, setOpen] = useState<boolean>(false)
  const isAdd = !info?.id
  const pushStatus = isAdd ? 'pending' : info?.pushStatus

  const selectedStatus = Form.useWatch('status', form)
  const selectedPushMode = (Form.useWatch('pushMode', form) as VersionPushMode | undefined) || 'immediate'

  const { data: versionRegionRes } = useRequest(getVersionRegionList)
  const versionRegionList = versionRegionRes?.data || []
  const treeData = useMemo(() => {
    return versionRegionList.map((item) => ({
      title: item.name,
      value: item.code,
      key: item.code,
      children: item.children?.map((child) => ({
        title: child.name,
        value: child.code,
        key: child.code
      }))
    }))
  }, [versionRegionList])

  const show = () => setOpen(true)
  const close = () => setOpen(false)

  useImperativeHandle(ref, () => ({ show, close }))

  useEffect(() => {
    if (!open) return
    if (!info?.id) {
      form.resetFields()
      form.setFieldsValue({
        abControl: false,
        status: 'update_prompt',
        pushMode: 'immediate',
        pushTime: null
      })
      return
    }
    const { blockedRegions, pushTime, status, ...rest } = info
    const normalizedStatus: Version.Status =
      status === 'mandatory_update' || status === 'update_prompt' || status === 'no_update_prompt' ? status : 'update_prompt'
    form.setFieldsValue({
      ...rest,
      status: normalizedStatus,
      blockedRegions: blockedRegions ? blockedRegions.split(',').filter(Boolean) : [],
      pushMode: info.pushMode || 'immediate',
      pushTime: pushTime && dayjs(pushTime).isValid() ? dayjs(pushTime) : null
    })
  }, [info, open, treeData.length, form])

  const deviceEditable = isVersionFieldEditable(pushStatus, 'device')
  const pushTimeEditable = isVersionFieldEditable(pushStatus, 'pushTime')

  return (
    <Modal
      trigger={trigger}
      open={open}
      title={isAdd ? <FormattedMessage id="mt.xinzengbanben" /> : <FormattedMessage id="mt.bianjibanben" />}
      form={form}
      showHeaderBg
      onFinish={async (values: VersionFormValues) => {
        const pushMode: VersionPushMode = values.pushMode || 'immediate'
        const formattedPushTime =
          pushMode === 'scheduled' && values.pushTime
            ? values.pushTime.format('YYYY-MM-DD HH:mm:ss')
            : new Date().toISOString().replace('T', ' ').slice(0, 19)

        if (pushTimeEditable && pushMode === 'scheduled') {
          const check = validateScheduledPushTime(pushMode, formattedPushTime)
          if (!check.valid) {
            antdMessage.error(check.message || '更新时间只能选择未来的时间')
            return false
          }
        }

        const params: Version.SubmitVersionParams = {
          id: info?.id,
          name: values.name,
          platform: values.platform,
          versionNumber: values.versionNumber,
          channelNumber: values.channelNumber,
          device: values.device,
          status: values.status || 'update_prompt',
          downloadUrl: values.downloadUrl,
          blockedRegions: (values.blockedRegions || []).join(','),
          abControl: Boolean(values.abControl),
          updateContent: values.updateContent,
          remark: values.remark,
          pushMode,
          pushStatus: pushMode === 'scheduled' ? 'pending' : 'pushed',
          pushTime: formattedPushTime
        }
        const reqFn = isAdd ? addVersion : updateVersion
        const res = await reqFn(params)
        const success = Boolean(res?.success)
        if (success) {
          message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
          reload?.()
          close()
        }
        return success
      }}
      onCancel={close}
      afterClose={() => {
        onClose?.()
      }}
    >
      {!isAdd && pushStatus === 'pushed' && <Alert type="info" showIcon message={t.pushedLockHint} className="mb-4" />}
      {selectedStatus === 'mandatory_update' && <Alert type="error" showIcon message={t.forceWarning} className="mb-4" />}

      <div className="grid grid-cols-2 gap-5 mb-4">
        <ProFormText autoFocus required name="name" label={intl.formatMessage({ id: 'mt.mingcheng' })} />
        <ProFormText name="platform" required label={intl.formatMessage({ id: 'mt.pingtai' })} />
        <ProFormText
          name="versionNumber"
          required
          label={intl.formatMessage({ id: 'mt.banbenhao' })}
          fieldProps={{
            prefix: <span className="text-gray-500">V</span>
          }}
          rules={[
            {
              required: true,
              validator: async (_, value: string) => {
                if (!value) {
                  return Promise.reject(new Error(intl.formatMessage({ id: 'mt.qingshurubanbenhao' })))
                }
                if (!/^\d+\.\d+\.\d+$/.test(value)) {
                  return Promise.reject(new Error(intl.formatMessage({ id: 'mt.banbenhaogeshibuzhengque' })))
                }
                return Promise.resolve()
              }
            }
          ]}
        />
        <ProFormText name="channelNumber" required label={intl.formatMessage({ id: 'mt.qudaohao' })} />
        <ProFormSelect
          name="device"
          showSearch={false}
          required
          disabled={!deviceEditable}
          label={intl.formatMessage({ id: 'mt.shebei' })}
          options={getEnum().enumToOptions('VersionDevice')}
        />
        <ProFormSelect
          name="status"
          required
          showSearch={false}
          label={intl.formatMessage({ id: 'mt.zhuangtai' })}
          options={getEnum().enumToOptions('VersionStatus')}
        />

        <ProFormText required name="downloadUrl" label={intl.formatMessage({ id: 'mt.xiazaidizhi' })} />
        <ProFormTreeSelect
          name="blockedRegions"
          required={false}
          label={intl.formatMessage({ id: 'mt.pingbiquyu' })}
          fieldProps={{
            treeData,
            treeCheckable: true,
            maxTagCount: 'responsive',
            showCheckedStrategy: TreeSelect.SHOW_PARENT,
            size: 'large',
            suffixIcon: <SelectSuffixIcon opacity={0.5} />
          }}
        />

        <Form.Item name="pushMode" label={t.pushModeLabel} initialValue="immediate">
          <Radio.Group disabled={!pushTimeEditable}>
            <Space>
              <Radio value="immediate">{t.immediate}</Radio>
              <Radio value="scheduled">{t.scheduled}</Radio>
            </Space>
          </Radio.Group>
        </Form.Item>

        {selectedPushMode === 'scheduled' ? (
          <Form.Item
            name="pushTime"
            label={t.scheduledTimeLabel}
            rules={[
              {
                required: true,
                validator: async (_, val: Dayjs | null) => {
                  const formatted = val ? val.format('YYYY-MM-DD HH:mm:ss') : ''
                  const check = validateScheduledPushTime('scheduled', formatted)
                  if (!check.valid) return Promise.reject(new Error(check.message))
                  return Promise.resolve()
                }
              }
            ]}
          >
            <DatePicker
              showTime
              size="large"
              className="w-full"
              disabled={!pushTimeEditable}
              format="YYYY-MM-DD HH:mm:ss"
              disabledDate={(current) => Boolean(current && current.isBefore(dayjs().startOf('day')))}
            />
          </Form.Item>
        ) : (
          <ProFormSwitch name="abControl" label={intl.formatMessage({ id: 'mt.kaiqiweibmain' })} initialValue={false} />
        )}
      </div>

      {selectedPushMode === 'scheduled' && (
        <div className="mb-3">
          <ProFormSwitch name="abControl" label={intl.formatMessage({ id: 'mt.kaiqiweibmain' })} initialValue={false} />
        </div>
      )}

      <div className="flex flex-col gap-y-5 mt-3">
        <ProFormTextArea
          required
          name="updateContent"
          label={intl.formatMessage({ id: 'mt.gengxinneirong' })}
          fieldProps={{ showCount: true, maxLength: 1000, autoSize: { minRows: 5, maxRows: 10 } }}
          rules={[
            {
              required: true,
              validator: async (_rule: unknown, value: string) => {
                if (!value) {
                  return Promise.reject(new Error(intl.formatMessage({ id: 'mt.qingshuruneirong' })))
                }
                return Promise.resolve()
              }
            }
          ]}
        />
        <ProFormTextArea
          name="remark"
          label={intl.formatMessage({ id: 'mt.beizhu' })}
          fieldProps={{ showCount: true, maxLength: 200, autoSize: { minRows: 2, maxRows: 4 } }}
        />
      </div>
    </Modal>
  )
})

export default ModalForm
