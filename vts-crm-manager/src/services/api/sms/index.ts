import qs from 'qs'

import { request } from '@/utils/request'

import type { SmsConfigItem, SmsListParams, SmsLogRawRecord, SmsSendMessageParams, SmsSendValidateParams, SmsSubmitPayload } from './types'

export type {
  SmsConfigItem,
  SmsDeliveryReceiveStatus,
  SmsDeliverySendStatus,
  SmsListParams,
  SmsLogQueryParams,
  SmsLogRawRecord,
  SmsLogRecord,
  SmsProviderCategory,
  SmsSceneCode,
  SmsSendMessageParams,
  SmsSendStats,
  SmsSendValidateParams,
  SmsStatus,
  SmsSubmitPayload,
  SmsTemplateItem,
  SmsTemplateMeta
} from './types'

export async function getSmsList(params?: SmsListParams) {
  return request<API.Response<API.PageResult<SmsConfigItem>>>('/api/blade-resource/sms/list', {
    method: 'GET',
    params
  })
}

export async function getSmsDetail(params: { id: string }) {
  return request<API.Response<SmsConfigItem>>('/api/blade-resource/sms/detail', {
    method: 'GET',
    params
  })
}

export async function submitSms(body: SmsSubmitPayload) {
  return request<API.Response<boolean>>('/api/blade-resource/sms/submit', {
    method: 'POST',
    data: body
  })
}

export async function removeSms(ids: string | string[]) {
  const normalizedIds = Array.isArray(ids) ? ids.join(',') : ids
  return request<API.Response<boolean>>(`/api/blade-resource/sms/remove?${qs.stringify({ ids: normalizedIds })}`, {
    method: 'POST'
  })
}

export async function enableSms(id: string) {
  return request<API.Response<boolean>>(`/api/blade-resource/sms/enable?${qs.stringify({ id })}`, {
    method: 'POST'
  })
}

export async function sendSmsValidate(params: SmsSendValidateParams) {
  return request<API.Response<Record<string, unknown>>>(
    `/api/blade-resource/sms/endpoint/send-validate?${qs.stringify({ phone: params.phone })}`,
    {
      method: 'POST'
    }
  )
}

export async function sendSmsMessage(params: SmsSendMessageParams) {
  return request<API.Response<boolean>>(
    `/api/blade-resource/sms/endpoint/send-message?${qs.stringify({
      code: params.code,
      params: params.params,
      nationCode: params.nationCode,
      phones: params.phones
    })}`,
    {
      method: 'POST'
    }
  )
}

export async function sendSmsNotice(phones: string) {
  return request<API.Response<boolean>>(`/api/blade-resource/sms/endpoint/send-notice?${qs.stringify({ phones })}`, {
    method: 'POST'
  })
}

export interface SmsLogFilterQuery {
  current?: number
  size?: number
  logId_equal?: string
  logData_like?: string
  logLevel_equal?: string
  createBy_like?: string
  createTime_ge?: string
  createTime_le?: string
}

export async function getSmsLogList(params: SmsLogFilterQuery) {
  return request<API.Response<API.PageResult<SmsLogRawRecord>>>('/api/blade-log/usual/list', {
    method: 'GET',
    params: {
      logId_equal: 'sms',
      ...params
    }
  })
}
