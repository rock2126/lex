import type {
  AccountEnvironment,
  CompanyUrlsConfig,
  CurrencyDefaultGroup,
  MultiLangText,
  NativeAccountTypeConfig,
  OpenAccountAgreementItem,
  OpenAccountMetaConfig,
  OpeningGroupOption
} from '@/services/api/tradeCore/openAccountSetting'

export const SUPPORTED_OPEN_ACCOUNT_LANGUAGES = [
  { code: 'en-US', label: 'English (en-US)', required: true },
  { code: 'zh-CN', label: '简体中文 (zh-CN)', required: false },
  { code: 'zh-TW', label: '繁體中文 (zh-TW)', required: false },
  { code: 'ja-JP', label: '日本語 (ja-JP)', required: false },
  { code: 'vi-VN', label: 'Tiếng Việt (vi-VN)', required: false },
  { code: 'th-TH', label: 'ภาษาไทย (th-TH)', required: false }
] as const

export const DEFAULT_COMPANY_URLS: CompanyUrlsConfig = {
  demoOpenUrl: '',
  realOpenUrl: '',
  propOpenUrl: '',
  personalCenterUrl: '',
  depositUrl: '',
  withdrawUrl: '',
  transferUrl: '',
  officialWebsiteUrl: '',
  supportUrl: '',
  customerServiceUrl: ''
}

export const COMPANY_URL_FIELDS: Array<{
  key: keyof CompanyUrlsConfig
  label: string
  placeholder: string
  hint?: string
}> = [
  { key: 'demoOpenUrl', label: 'Demo 开户 URL', placeholder: 'https://.../open-demo' },
  { key: 'realOpenUrl', label: 'Real 开户 URL', placeholder: 'https://.../open-real' },
  { key: 'propOpenUrl', label: 'Prop 开户 URL', placeholder: 'https://.../open-prop' },
  { key: 'personalCenterUrl', label: '个人中心 URL', placeholder: 'https://.../profile' },
  { key: 'depositUrl', label: '存款 URL', placeholder: 'https://.../deposit' },
  { key: 'withdrawUrl', label: '取款 URL', placeholder: 'https://.../withdraw' },
  { key: 'transferUrl', label: '转账 URL', placeholder: 'https://.../transfer' },
  { key: 'officialWebsiteUrl', label: '官方网站 URL', placeholder: 'https://...' },
  { key: 'supportUrl', label: 'Support URL', placeholder: 'https://.../support' },
  {
    key: 'customerServiceUrl',
    label: 'Customer Service URL',
    placeholder: 'https://.../cs?platform=ct4',
    hint: '若 URL 包含 ?platform=ct4（兼容原型旧拼写 ?platfom=ct4），客户端将自动追加语言、暗黑主题及 APP 参数；否则直接打开外部链接。'
  }
]

export const DEFAULT_OPEN_ACCOUNT_META: OpenAccountMetaConfig = {
  declarations: [{ language: 'en-US', content: '' }],
  agreements: [{ id: 'agreement-en', language: 'en-US', title: '', url: '', required: true }],
  companyUrls: { ...DEFAULT_COMPANY_URLS },
  filterOfficialServerInList: true
}

export type OpenAccountResolutionMode = 'EMBEDDED_H5_URL' | 'NATIVE_CONFIG' | 'HIDDEN_WATCH_ONLY'

export interface OpenAccountResolutionResult {
  environment: AccountEnvironment
  mode: OpenAccountResolutionMode
  targetUrl?: string
  nativeConfigs: NativeAccountTypeConfig[]
  reason: string
}

/**
 * 20260616 rule update:
 * Priority is ALWAYS Company Opening URL (embedded H5) > Native account type configuration.
 * If both are empty for that environment, hide the Real/Demo open-account CTA (watch-only remains).
 */
export function resolveOpenAccountEntry(
  environment: AccountEnvironment,
  companyUrls: Partial<CompanyUrlsConfig>,
  nativeConfigs: readonly NativeAccountTypeConfig[]
): OpenAccountResolutionResult {
  const rawUrl = environment === 'REAL' ? companyUrls.realOpenUrl : companyUrls.demoOpenUrl
  const trimmedUrl = (rawUrl || '').trim()

  if (trimmedUrl.length > 0) {
    return {
      environment,
      mode: 'EMBEDDED_H5_URL',
      targetUrl: trimmedUrl,
      nativeConfigs: [],
      reason: '20260616 规则：优先使用公司开户链接（内嵌 H5）'
    }
  }

  const matchedNative = nativeConfigs.filter(
    (item) => item.environment === environment && item.status !== 'DISABLED' && item.groupIds.length > 0
  )

  if (matchedNative.length > 0) {
    return {
      environment,
      mode: 'NATIVE_CONFIG',
      nativeConfigs: matchedNative,
      reason: '公司开户 URL 为空，回退使用原生开户页面配置'
    }
  }

  return {
    environment,
    mode: 'HIDDEN_WATCH_ONLY',
    nativeConfigs: [],
    reason: '公司开户 URL 与原生开户配置均为空，隐藏开户按钮（仅保留观摩入口）'
  }
}

export interface CustomerServiceUrlBuildOptions {
  language?: string
  darkMode?: boolean
  platformApp?: string
}

export interface CustomerServiceUrlResult {
  isCt4Integrated: boolean
  resolvedUrl: string
  usedLegacyTypoKey: boolean
}

/**
 * Supports `?platform=ct4` (canonical) and prototype typo `?platfom=ct4`.
 * When matched, appends language / theme / app query params; otherwise returns external URL unchanged.
 */
export function resolveCustomerServiceUrl(rawUrl: string, options: CustomerServiceUrlBuildOptions = {}): CustomerServiceUrlResult {
  const trimmed = (rawUrl || '').trim()
  if (!trimmed) {
    return { isCt4Integrated: false, resolvedUrl: '', usedLegacyTypoKey: false }
  }

  try {
    const parsed = new URL(trimmed)
    const platformVal = parsed.searchParams.get('platform')
    const legacyVal = parsed.searchParams.get('platfom')
    const isCanonical = platformVal?.toLowerCase() === 'ct4'
    const isLegacy = !isCanonical && legacyVal?.toLowerCase() === 'ct4'

    if (!isCanonical && !isLegacy) {
      return { isCt4Integrated: false, resolvedUrl: trimmed, usedLegacyTypoKey: false }
    }

    if (options.language) parsed.searchParams.set('lang', options.language)
    if (options.darkMode !== undefined) parsed.searchParams.set('theme', options.darkMode ? 'dark' : 'light')
    if (options.platformApp) parsed.searchParams.set('app', options.platformApp)

    return {
      isCt4Integrated: true,
      resolvedUrl: parsed.toString(),
      usedLegacyTypoKey: isLegacy
    }
  } catch {
    const lower = trimmed.toLowerCase()
    const isCanonical = lower.includes('platform=ct4')
    const isLegacy = !isCanonical && lower.includes('platfom=ct4')
    return {
      isCt4Integrated: isCanonical || isLegacy,
      resolvedUrl: trimmed,
      usedLegacyTypoKey: isLegacy
    }
  }
}

export function filterOfficialEditionServers(groups: readonly OpeningGroupOption[], filterOfficialServer: boolean): OpeningGroupOption[] {
  if (!filterOfficialServer) return [...groups]
  return groups.filter((group) => !group.isOfficialServer)
}

export function getOccupiedGroupIds(configs: readonly NativeAccountTypeConfig[], excludeConfigId?: string): Set<string> {
  const occupied = new Set<string>()
  for (const cfg of configs) {
    if (excludeConfigId && cfg.id === excludeConfigId) continue
    for (const gid of cfg.groupIds) {
      occupied.add(gid)
    }
  }
  return occupied
}

export function validateAgreements(agreements: readonly OpenAccountAgreementItem[]): { valid: boolean; message?: string } {
  if (agreements.length === 0) {
    return { valid: false, message: '协议及条款至少需要保留 English 首条配置' }
  }
  const first = agreements[0]
  if (first.language !== 'en-US' && first.language.toLowerCase() !== 'english') {
    return { valid: false, message: '协议及条款首位必须为 English（不可删除或移位）' }
  }
  if (!first.title.trim() || !first.url.trim()) {
    return { valid: false, message: 'English 协议标题与链接为必填项' }
  }
  for (const item of agreements) {
    if ((item.title.trim() && !item.url.trim()) || (!item.title.trim() && item.url.trim())) {
      return { valid: false, message: `语言 ${item.language} 的协议标题与链接需同时填写` }
    }
  }
  return { valid: true }
}

export function validateEnglishNameRequired(names: readonly MultiLangText[]): { valid: boolean; message?: string } {
  const english = names.find((item) => item.language === 'en-US' || item.language.toLowerCase() === 'english')
  if (!english || !english.content.trim()) {
    return { valid: false, message: '账户类型名称的 English 项为必填项' }
  }
  return { valid: true }
}

export function reconcileCurrencyDefaults(
  selectedGroups: readonly OpeningGroupOption[],
  existingDefaults: readonly CurrencyDefaultGroup[]
): CurrencyDefaultGroup[] {
  const byCurrency = new Map<string, OpeningGroupOption[]>()
  for (const g of selectedGroups) {
    const list = byCurrency.get(g.currency) || []
    list.push(g)
    byCurrency.set(g.currency, list)
  }

  const next: CurrencyDefaultGroup[] = []
  for (const [currency, groups] of byCurrency.entries()) {
    const prev = existingDefaults.find((item) => item.currency === currency)
    const stillValid = prev && groups.some((g) => g.id === prev.groupId)
    const chosen = stillValid ? groups.find((g) => g.id === prev.groupId) || groups[0] : groups[0]
    next.push({
      currency,
      groupId: chosen.id,
      groupCode: chosen.groupCode
    })
  }
  return next
}
