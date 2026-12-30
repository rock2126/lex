import { useIntl } from '@umijs/max'
import { useCallback } from 'react'

import en from '@/locales/en-US/support'
import cn from '@/locales/zh-CN/support'
import tw from '@/locales/zh-TW/support'

type Message = keyof typeof cn extends `support.${infer Key}` ? Key : never
export type DeskText = (key: Message, values?: Record<string, string | number>) => string

export function useDeskText(): DeskText {
  const intl = useIntl()
  return useCallback<DeskText>((key, values) => intl.formatMessage({ id: 'support.' + key }, values), [intl])
}

const tags = [
  'tagDeposit',
  'tagLeverage',
  'tagKyc',
  'tagWithdrawal',
  'tagPlatform',
  'tagSignIn',
  'tagCommission',
  'tagOrder',
  'tagChannel',
  'tagRegistration',
  'tagVip',
  'tagComplaint',
  'tagFollowUp'
] as const
export const tagLabels = tags.map((key) => cn[`support.${key}`])
const tagKeys = new Map<string, Message>()
for (const messages of [cn, tw, en]) {
  for (const key of tags) tagKeys.set(messages[`support.${key}`], key)
}

export function localizedTag(label: string, tr: DeskText) {
  const key = tagKeys.get(label)
  return key ? tr(key) : label
}

const actions = new Map<string, Message>([
  ['AUTO_ASSIGNED', 'auditAuto'],
  ['AI_ENABLED', 'aiEnabled'],
  ['AI_DISABLED', 'aiDisabled'],
  ['QUEUE_GRANTED', 'auditGrant'],
  ['QUEUE_REVOKED', 'auditRevoke'],
  ['POLICY', 'auditPolicy'],
  ['STAFF', 'auditStaff'],
  ['NOTE', 'noteSaved'],
  ['METADATA', 'auditMetadata'],
  ['RATING', 'serviceRating']
])

export function auditLabel(action: string, tr: DeskText) {
  const key = actions.get(action)
  return key ? tr(key) : action
}
