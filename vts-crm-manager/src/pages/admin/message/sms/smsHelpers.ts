import type { SmsLogFilterQuery } from '@/services/api/sms'
import type {
  SmsConfigItem,
  SmsDeliveryReceiveStatus,
  SmsDeliverySendStatus,
  SmsLogQueryParams,
  SmsLogRawRecord,
  SmsLogRecord,
  SmsProviderCategory,
  SmsSceneCode,
  SmsSendMessageParams,
  SmsSendStats,
  SmsStatus,
  SmsSubmitPayload,
  SmsTemplateItem,
  SmsTemplateMeta
} from '@/services/api/sms/types'

export const SMS_STATUS_DISABLE: SmsStatus = 1
export const SMS_STATUS_ENABLE: SmsStatus = 2

export const SMS_TEMPLATE_META_MARKER = '__SMS_TEMPLATE_META__:'

export interface SmsProviderOption {
  value: SmsProviderCategory
  label: string
  code: string
  accessKeyLabel: string
  secretKeyLabel: string
  regionLabel: string
  signNameLabel: string
  templateIdLabel: string
}

export const SMS_PROVIDER_OPTIONS: SmsProviderOption[] = [
  {
    value: 3,
    label: '阿里云短信 (Aliyun)',
    code: 'aliyun',
    accessKeyLabel: 'AccessKey ID',
    secretKeyLabel: 'AccessKey Secret',
    regionLabel: '服务区域 (Region ID)',
    signNameLabel: '短信签名 (Sign Name)',
    templateIdLabel: '默认模板 ID (Template Code)'
  },
  {
    value: 6,
    label: 'Twilio',
    code: 'twilio',
    accessKeyLabel: 'Account SID',
    secretKeyLabel: 'Auth Token',
    regionLabel: '服务区域 / Endpoint',
    signNameLabel: 'Messaging Service SID',
    templateIdLabel: 'Content SID / Template ID'
  },
  {
    value: 1,
    label: '云片短信 (Yunpian)',
    code: 'yunpian',
    accessKeyLabel: 'API Key',
    secretKeyLabel: 'Secret Key',
    regionLabel: 'API Endpoint',
    signNameLabel: '短信签名',
    templateIdLabel: '模板 ID'
  },
  {
    value: 2,
    label: '七牛云短信 (Qiniu)',
    code: 'qiniu',
    accessKeyLabel: 'AccessKey',
    secretKeyLabel: 'SecretKey',
    regionLabel: '服务区域',
    signNameLabel: '短信签名',
    templateIdLabel: '模板 ID'
  }
]

export interface SmsSceneOption {
  value: SmsSceneCode
  label: string
  description: string
}

export const SMS_SCENE_OPTIONS: SmsSceneOption[] = [
  { value: 'REGISTER_CODE', label: '注册验证码', description: '新用户注册手机号验证' },
  { value: 'SECURITY_CODE', label: '安全验证码', description: '找回密码、修改密码、2FA 安全校验' },
  { value: 'LOGIN_CODE', label: '登录验证码', description: '手机动态验证码登录' },
  { value: 'GENERAL_NOTICE', label: '通用通知', description: '系统业务事件短信通知' }
]

const VALID_CATEGORIES = new Set<number>(SMS_PROVIDER_OPTIONS.map((item) => item.value))
const VALID_SCENES = new Set<string>(SMS_SCENE_OPTIONS.map((item) => item.value))

export function getSmsProviderOption(category?: number): SmsProviderOption {
  return SMS_PROVIDER_OPTIONS.find((item) => item.value === category) || SMS_PROVIDER_OPTIONS[0]
}

export function getSmsProviderLabel(category?: number, fallbackName?: string): string {
  const matched = SMS_PROVIDER_OPTIONS.find((item) => item.value === category)
  return matched ? matched.label : fallbackName || '未知服务商'
}

export function getSmsSceneLabel(scene: SmsSceneCode): string {
  return SMS_SCENE_OPTIONS.find((item) => item.value === scene)?.label || scene
}

export function isSmsEnabled(status?: number): boolean {
  return status === SMS_STATUS_ENABLE
}

export function maskSecret(secret?: string | null): string {
  const value = (secret || '').trim()
  if (!value) return '—'
  if (value.length <= 6) return '******'
  return `${value.slice(0, 3)}****${value.slice(-3)}`
}

export interface ValidationResult<T> {
  valid: boolean
  error?: string
  data?: T
}

export function validateSmsGatewayPayload(values: {
  id?: string
  smsCode?: string
  category?: number
  accessKey?: string
  secretKey?: string
  regionId?: string
  signName?: string
  templateId?: string
  remark?: string
  status?: SmsStatus
}): ValidationResult<SmsSubmitPayload> {
  const smsCode = (values.smsCode || '').trim()
  if (!smsCode) {
    return { valid: false, error: '请输入网关资源编号 (smsCode)' }
  }
  if (!/^[a-zA-Z0-9._-]{2,64}$/.test(smsCode)) {
    return { valid: false, error: '资源编号仅支持 2-64 位字母、数字、点、下划线或连字符' }
  }
  if (values.category === undefined || !VALID_CATEGORIES.has(values.category)) {
    return { valid: false, error: '请选择有效的通道服务商' }
  }
  const accessKey = (values.accessKey || '').trim()
  const secretKey = (values.secretKey || '').trim()
  if (!accessKey) {
    return { valid: false, error: '请输入 AccessKey / Account SID' }
  }
  if (!values.id && !secretKey) {
    return { valid: false, error: '请输入 SecretKey / Auth Token' }
  }
  const signName = (values.signName || '').trim()
  if (!signName) {
    return { valid: false, error: '请输入短信签名 / Messaging Service SID' }
  }

  const payload: SmsSubmitPayload = {
    ...(values.id ? { id: String(values.id) } : {}),
    smsCode,
    category: values.category as SmsProviderCategory,
    accessKey,
    ...(secretKey ? { secretKey } : {}),
    regionId: (values.regionId || '').trim(),
    signName,
    templateId: (values.templateId || '').trim(),
    remark: (values.remark || '').trim(),
    status: values.status ?? SMS_STATUS_DISABLE
  }
  return { valid: true, data: payload }
}

export function parseSmsTemplateMeta(record: Pick<SmsConfigItem, 'smsCode' | 'signName' | 'remark'>): SmsTemplateMeta {
  const rawRemark = (record.remark || '').trim()
  if (rawRemark.startsWith(SMS_TEMPLATE_META_MARKER)) {
    try {
      const parsed = JSON.parse(rawRemark.slice(SMS_TEMPLATE_META_MARKER.length)) as Partial<SmsTemplateMeta>
      const scenes = Array.isArray(parsed.scenes)
        ? parsed.scenes.filter((item): item is SmsSceneCode => typeof item === 'string' && VALID_SCENES.has(item))
        : []
      return {
        templateName: (parsed.templateName || record.smsCode || '').trim(),
        scenes: scenes.length > 0 ? scenes : ['REGISTER_CODE'],
        content: (parsed.content || '').trim(),
        gatewayCode: (parsed.gatewayCode || record.smsCode || '').trim(),
        senderId: (parsed.senderId || record.signName || '').trim(),
        note: (parsed.note || '').trim()
      }
    } catch {
      // Fallback to plain text remark below.
    }
  }

  return {
    templateName: record.smsCode || '',
    scenes: ['REGISTER_CODE'],
    content: rawRemark,
    gatewayCode: record.smsCode || '',
    senderId: record.signName || '',
    note: rawRemark
  }
}

export function serializeSmsTemplateMeta(meta: SmsTemplateMeta): string {
  return `${SMS_TEMPLATE_META_MARKER}${JSON.stringify({
    templateName: meta.templateName.trim(),
    scenes: meta.scenes,
    content: meta.content.trim(),
    gatewayCode: (meta.gatewayCode || '').trim(),
    senderId: (meta.senderId || '').trim(),
    note: (meta.note || '').trim()
  })}`
}

export function toSmsTemplateItem(record: SmsConfigItem): SmsTemplateItem {
  const meta = parseSmsTemplateMeta(record)
  return {
    ...record,
    id: String(record.id),
    templateName: meta.templateName || record.smsCode,
    scenes: meta.scenes,
    content: meta.content,
    gatewayCode: meta.gatewayCode || record.smsCode,
    senderId: meta.senderId || record.signName || '',
    note: meta.note || ''
  }
}

export function validateSmsTemplatePayload(values: {
  id?: string
  templateName?: string
  smsCode?: string
  category?: number
  templateId?: string
  signName?: string
  scenes?: SmsSceneCode[]
  content?: string
  accessKey?: string
  secretKey?: string
  regionId?: string
  gatewayCode?: string
  note?: string
  status?: SmsStatus
}): ValidationResult<SmsSubmitPayload> {
  const templateName = (values.templateName || '').trim()
  if (!templateName) {
    return { valid: false, error: '请输入模板名称' }
  }
  const smsCode = (values.smsCode || '').trim()
  if (!smsCode) {
    return { valid: false, error: '请输入模板资源编号 (smsCode)' }
  }
  if (values.category === undefined || !VALID_CATEGORIES.has(values.category)) {
    return { valid: false, error: '请选择通道服务商' }
  }
  const templateId = (values.templateId || '').trim()
  if (!templateId) {
    return { valid: false, error: '请输入服务商模板 ID' }
  }
  const signName = (values.signName || '').trim()
  if (!signName) {
    return { valid: false, error: '请输入短信签名 / 发送人 ID' }
  }
  const scenes = (values.scenes || []).filter((item): item is SmsSceneCode => VALID_SCENES.has(item))
  if (scenes.length === 0) {
    return { valid: false, error: '请至少选择一个发送场景' }
  }
  const content = (values.content || '').trim()
  if (!content) {
    return { valid: false, error: '请输入模板内容' }
  }

  const remark = serializeSmsTemplateMeta({
    templateName,
    scenes,
    content,
    gatewayCode: values.gatewayCode || smsCode,
    senderId: signName,
    note: values.note || ''
  })

  return {
    valid: true,
    data: {
      ...(values.id ? { id: String(values.id) } : {}),
      smsCode,
      category: values.category as SmsProviderCategory,
      templateId,
      signName,
      accessKey: (values.accessKey || '').trim(),
      ...(values.secretKey ? { secretKey: values.secretKey.trim() } : {}),
      regionId: (values.regionId || '').trim(),
      remark,
      status: values.status ?? SMS_STATUS_DISABLE
    }
  }
}

export function findDuplicateTemplateConflict(
  candidate: { id?: string; category: SmsProviderCategory; scenes: SmsSceneCode[]; status?: SmsStatus },
  existing: SmsTemplateItem[]
): SmsTemplateItem | undefined {
  if (candidate.status !== SMS_STATUS_ENABLE) return undefined
  const sceneSet = new Set(candidate.scenes)
  return existing.find((item) => {
    if (candidate.id && String(item.id) === String(candidate.id)) return false
    if (!isSmsEnabled(item.status)) return false
    if (item.category !== candidate.category) return false
    return item.scenes.some((scene) => sceneSet.has(scene))
  })
}

export function renderTemplatePreview(content: string, code = '123456'): string {
  if (!content) return ''
  return content.replace(/#Message#/g, code).replace(/\$\{code\}/g, code)
}

export function validateTestSmsParams(values: {
  mode: 'validate' | 'message'
  code?: string
  nationCode?: string
  phones?: string
  paramsJson?: string
}): ValidationResult<{ mode: 'validate'; phone: string } | ({ mode: 'message' } & SmsSendMessageParams)> {
  const phonesRaw = (values.phones || '').trim()
  if (!phonesRaw) {
    return { valid: false, error: '请输入接收手机号' }
  }
  const phoneList = phonesRaw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

  if (phoneList.length === 0 || phoneList.some((p) => !/^\+?\d{6,16}$/.test(p))) {
    return { valid: false, error: '手机号格式不正确，仅支持 6-16 位数字（可带 + 前缀），多个用英文逗号分隔' }
  }

  if (values.mode === 'validate') {
    if (phoneList.length > 1) {
      return { valid: false, error: '验证码测试每次仅支持单个手机号' }
    }
    return { valid: true, data: { mode: 'validate', phone: phoneList[0] } }
  }

  const code = (values.code || '').trim()
  if (!code) {
    return { valid: false, error: '请选择或输入短信网关资源编号 (code)' }
  }
  const nationCode = (values.nationCode || '').trim().replace(/^\+/, '')
  if (!/^\d{1,5}$/.test(nationCode)) {
    return { valid: false, error: '请输入有效的国际区号（例如 86、852、1）' }
  }

  const rawJson = (values.paramsJson || '{}').trim()
  let parsedParams: unknown
  try {
    parsedParams = JSON.parse(rawJson)
  } catch {
    return { valid: false, error: '模板参数必须是合法的 JSON 对象，例如 {"code":"123456"}' }
  }
  if (!parsedParams || typeof parsedParams !== 'object' || Array.isArray(parsedParams)) {
    return { valid: false, error: '模板参数必须是 JSON 键值对象' }
  }
  const normalizedMap: Record<string, string> = {}
  for (const [key, val] of Object.entries(parsedParams as Record<string, unknown>)) {
    normalizedMap[key] = val === null || val === undefined ? '' : String(val)
  }

  return {
    valid: true,
    data: {
      mode: 'message',
      code,
      nationCode,
      phones: phoneList.join(','),
      params: JSON.stringify(normalizedMap)
    }
  }
}

function maskRecipient(phone?: string): string {
  const raw = (phone || '').trim()
  if (!raw) return '—'
  if (raw.length <= 4) return '***'
  if (raw.length === 7) return `${raw.slice(0, 2)}***${raw.slice(-2)}`
  return `${raw.slice(0, 3)}****${raw.slice(-4)}`
}

function mapCallbackStatuses(
  callbackCode: unknown,
  logLevel: string,
  explicitSuccess?: boolean
): { sendStatus: SmsDeliverySendStatus; receiveStatus: SmsDeliveryReceiveStatus } {
  if (callbackCode !== undefined && callbackCode !== null && String(callbackCode) !== '') {
    const code = Number(callbackCode)
    if (code === 0) return { sendStatus: 'SUCCESS', receiveStatus: 'WAITING' }
    if (code === 1) return { sendStatus: 'FAILED', receiveStatus: 'FAILED' }
    if (code === 2) return { sendStatus: 'SUCCESS', receiveStatus: 'SUCCESS' }
    if (code === 3) return { sendStatus: 'SUCCESS', receiveStatus: 'FAILED' }
  }
  if (explicitSuccess === false || logLevel.toUpperCase() === 'ERROR') {
    return { sendStatus: 'FAILED', receiveStatus: 'FAILED' }
  }
  if (explicitSuccess === true) {
    return { sendStatus: 'SUCCESS', receiveStatus: 'SUCCESS' }
  }
  if (logLevel.toUpperCase() === 'WARN') {
    return { sendStatus: 'SENDING', receiveStatus: 'WAITING' }
  }
  return { sendStatus: 'SUCCESS', receiveStatus: 'WAITING' }
}

/**
 * Safely parses a blade-log LogUsual SMS record without ever exposing raw OTP codes
 * or sensitive request params.
 */
export function parseSmsLogRecord(raw: SmsLogRawRecord, index = 0): SmsLogRecord {
  const logLevel = String(raw.logLevel || 'INFO')
  let summary = String(raw.logId || 'sms')
  let provider = '—'
  let scene = '—'
  let recipient = '—'
  let region = '—'
  let callbackCode: unknown
  let explicitSuccess: boolean | undefined

  if (raw.logData) {
    try {
      const parsed = JSON.parse(raw.logData) as Record<string, unknown>
      if (typeof parsed.description === 'string' && parsed.description.trim()) {
        summary = parsed.description.trim()
      } else if (typeof parsed.message === 'string' && parsed.message.trim()) {
        summary = parsed.message.trim()
      }
      if (typeof parsed.provider === 'string' && parsed.provider.trim()) {
        provider = parsed.provider.trim()
      } else if (typeof parsed.channel === 'string' && parsed.channel.trim()) {
        provider = parsed.channel.trim()
      } else if (typeof parsed.smsCode === 'string' && parsed.smsCode.trim()) {
        provider = parsed.smsCode.trim()
      }
      if (typeof parsed.scene === 'string' && parsed.scene.trim()) {
        scene = parsed.scene.trim()
      }
      if (typeof parsed.phone === 'string' && parsed.phone.trim()) {
        recipient = maskRecipient(parsed.phone)
      } else if (typeof parsed.recipient === 'string' && parsed.recipient.trim()) {
        recipient = maskRecipient(parsed.recipient)
      }
      if (typeof parsed.region === 'string' && parsed.region.trim()) {
        region = parsed.region.trim()
      } else if (typeof parsed.nationCode === 'string' && parsed.nationCode.trim()) {
        region = `+${parsed.nationCode.replace(/^\+/, '')}`
      }
      callbackCode = parsed.callbackStatus ?? parsed.statusCode
      if (typeof parsed.success === 'boolean') {
        explicitSuccess = parsed.success
      }
    } catch {
      summary = String(raw.logId || 'sms')
    }
  }

  const statuses = mapCallbackStatuses(callbackCode, logLevel, explicitSuccess)

  return {
    id: raw.id !== undefined && raw.id !== null ? String(raw.id) : `sms-log-${index}`,
    createTime: raw.createTime || '—',
    createBy: raw.createBy || '—',
    serviceId: raw.serviceId || 'blade-resource',
    requestUri: raw.requestUri || '—',
    remoteIp: raw.remoteIp || '—',
    logLevel,
    summary,
    provider,
    scene,
    recipient,
    region,
    sendStatus: statuses.sendStatus,
    receiveStatus: statuses.receiveStatus
  }
}

export function computeSmsSendStats(records: SmsLogRecord[]): SmsSendStats {
  const stats: SmsSendStats = {
    total: records.length,
    sentSuccess: 0,
    sentFailed: 0,
    pending: 0,
    delivered: 0,
    deliveryFailed: 0,
    waitingCallback: 0
  }

  for (const item of records) {
    if (item.sendStatus === 'SUCCESS') stats.sentSuccess += 1
    else if (item.sendStatus === 'FAILED') stats.sentFailed += 1
    else stats.pending += 1

    if (item.receiveStatus === 'SUCCESS') stats.delivered += 1
    else if (item.receiveStatus === 'FAILED') stats.deliveryFailed += 1
    else if (item.receiveStatus === 'WAITING') stats.waitingCallback += 1
  }

  return stats
}

export function buildSmsLogQueryParams(params: SmsLogQueryParams): SmsLogFilterQuery {
  const current = params.current ?? 1
  const size = params.size ?? params.pageSize ?? 20
  const query: SmsLogFilterQuery = {
    current,
    size,
    logId_equal: 'sms'
  }
  const keyword = (params.keyword || '').trim()
  if (keyword) {
    query.logData_like = keyword
  }
  const createBy = (params.createBy || '').trim()
  if (createBy) {
    query.createBy_like = createBy
  }
  const logLevel = (params.logLevel || '').trim()
  if (logLevel) {
    query.logLevel_equal = logLevel
  }
  if (params.startTime) {
    query.createTime_ge = params.startTime.includes(':') ? params.startTime : `${params.startTime} 00:00:00`
  }
  if (params.endTime) {
    query.createTime_le = params.endTime.includes(':') ? params.endTime : `${params.endTime} 23:59:59`
  }
  return query
}
