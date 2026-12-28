export type SmsProviderCategory = 1 | 2 | 3 | 6

export type SmsStatus = 1 | 2

export type SmsSceneCode = 'REGISTER_CODE' | 'SECURITY_CODE' | 'LOGIN_CODE' | 'GENERAL_NOTICE'

export interface SmsConfigItem {
  id: string
  tenantId?: string
  smsCode: string
  templateId?: string
  category: SmsProviderCategory
  categoryName?: string
  accessKey?: string
  secretKey?: string
  regionId?: string
  signName?: string
  remark?: string
  status?: SmsStatus
  statusName?: string
  createTime?: string
  updateTime?: string
  createUser?: string
  updateUser?: string
}

export interface SmsListParams {
  current?: number
  size?: number
  smsCode?: string
  category?: SmsProviderCategory
  status?: SmsStatus
  signName?: string
  templateId?: string
}

export interface SmsSubmitPayload {
  id?: string
  smsCode: string
  category: SmsProviderCategory
  accessKey?: string
  secretKey?: string
  regionId?: string
  signName?: string
  templateId?: string
  remark?: string
  status?: SmsStatus
}

export interface SmsSendValidateParams {
  phone: string
}

export interface SmsSendMessageParams {
  code: string
  nationCode: string
  phones: string
  params: string
}

export interface SmsTemplateMeta {
  templateName: string
  scenes: SmsSceneCode[]
  content: string
  gatewayCode?: string
  senderId?: string
  regions?: string[]
  accountGroups?: string[]
  note?: string
}

export interface SmsTemplateItem extends SmsConfigItem {
  templateName: string
  scenes: SmsSceneCode[]
  content: string
  gatewayCode: string
  senderId: string
  note: string
}

export type SmsDeliverySendStatus = 'PENDING' | 'SENDING' | 'SUCCESS' | 'FAILED'

export type SmsDeliveryReceiveStatus = 'PENDING' | 'WAITING' | 'SUCCESS' | 'FAILED'

export interface SmsLogRawRecord {
  id?: string
  createTime?: string
  createBy?: string
  serviceId?: string
  method?: string
  requestUri?: string
  remoteIp?: string
  logId?: string
  logLevel?: string
  logData?: string
  params?: string
}

export interface SmsLogRecord {
  id: string
  createTime: string
  createBy: string
  serviceId: string
  requestUri: string
  remoteIp: string
  logLevel: string
  summary: string
  provider: string
  scene: string
  recipient: string
  region: string
  sendStatus: SmsDeliverySendStatus
  receiveStatus: SmsDeliveryReceiveStatus
}

export interface SmsLogQueryParams {
  current?: number
  pageSize?: number
  size?: number
  keyword?: string
  startTime?: string
  endTime?: string
  logLevel?: string
  createBy?: string
}

export interface SmsSendStats {
  total: number
  sentSuccess: number
  sentFailed: number
  pending: number
  delivered: number
  deliveryFailed: number
  waitingCallback: number
}
