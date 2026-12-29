export type WsUserTopicInfo = {
  tenant_id?: string | null
  user_id?: string | number | null
  role_id?: string | number | Array<string | number> | null
  dept_id?: string | number | Array<string | number> | null
  post_id?: string | number | Array<string | number> | null
}

function normalizeSegment(value: unknown): string {
  if (value === undefined || value === null) return ''
  const trimmed = String(value).trim()
  if (!trimmed) return ''
  const lower = trimmed.toLowerCase()
  if (lower === 'undefined' || lower === 'null') return ''
  if (trimmed.includes('/') || /\s/.test(trimmed)) return ''
  return trimmed
}

export function splitValidTopicIds(raw: unknown): string[] {
  if (raw === undefined || raw === null) return []
  const items = Array.isArray(raw) ? raw : String(raw).split(',')
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of items) {
    const id = normalizeSegment(item)
    if (!id || seen.has(id)) continue
    seen.add(id)
    result.push(id)
  }
  return result
}

export function buildMessageSubscribeTopics(userInfo?: WsUserTopicInfo | null, defaultTenantId = '000000'): string[] {
  const userId = normalizeSegment(userInfo?.user_id)
  if (!userId) return []

  const tenantId = normalizeSegment(userInfo?.tenant_id) || defaultTenantId
  const topics: string[] = [`/${tenantId}/public/1`]

  const membershipFields: Array<{ kind: 'role' | 'dept' | 'post'; raw: unknown }> = [
    { kind: 'role', raw: userInfo?.role_id },
    { kind: 'dept', raw: userInfo?.dept_id },
    { kind: 'post', raw: userInfo?.post_id }
  ]

  for (const { kind, raw } of membershipFields) {
    for (const id of splitValidTopicIds(raw)) {
      topics.push(`/${tenantId}/${kind}/${id}`)
    }
  }

  topics.push(`/${tenantId}/user/${userId}`)
  return topics
}

export function buildSymbolSubscribeTopic(
  kind: 'symbol' | 'depth',
  item?: { symbol?: unknown; accountGroupId?: unknown; quoteSourceCode?: unknown } | null,
  tenantId = '000000'
): string {
  const symbol = normalizeSegment(item?.symbol)
  if (!symbol) return ''
  const accountGroupId = normalizeSegment(item?.accountGroupId)
  if (accountGroupId) {
    return `/${tenantId}/${kind}/${symbol}/${accountGroupId}`
  }
  const quoteSourceCode = normalizeSegment(item?.quoteSourceCode)
  if (quoteSourceCode) {
    return `/${tenantId}/${kind}/${quoteSourceCode}/${symbol}`
  }
  return ''
}
