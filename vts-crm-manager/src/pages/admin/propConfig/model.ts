export type PropLanguageCode = 'zh-CN' | 'zh-TW' | 'en-US' | 'ar-SA' | 'ms-MY' | 'th-TH'

export interface PropLanguageOption {
  code: PropLanguageCode
  shortLabel: string
  label: string
}

export const PROP_LANGUAGES: readonly PropLanguageOption[] = [
  { code: 'zh-CN', shortLabel: '简', label: '简体中文' },
  { code: 'zh-TW', shortLabel: '繁', label: '繁體中文' },
  { code: 'en-US', shortLabel: '英', label: 'English' },
  { code: 'ar-SA', shortLabel: '阿', label: 'العربية' },
  { code: 'ms-MY', shortLabel: '马', label: 'Bahasa Melayu' },
  { code: 'th-TH', shortLabel: '泰', label: 'ไทย' }
]

export type PropSectionKey = 'tdk' | 'banner' | 'steps' | 'advantages' | 'accountCompare' | 'reviews' | 'faq'

export interface PropTdkConfig {
  title: string
  description: string
}

export interface PropBannerButton {
  id: string
  label: string
  url: string
}

export interface PropBannerConfig {
  /** Shared/non-translated media & carousel settings */
  images: string[]
  autoPlay: boolean
  intervalSeconds: number
  /** 0-2 buttons, translatable */
  buttons: PropBannerButton[]
}

export interface PropChallengeStepItem {
  id: string
  title: string
  description: string
}

export interface PropStepsConfig {
  name: string
  description: string
  items: PropChallengeStepItem[]
}

export interface PropFeatureItem {
  id: string
  name: string
}

export interface PropAdvantageItem {
  id: string
  iconUrl: string
  title: string
  description: string
}

export interface PropAdvantagesConfig {
  name: string
  description: string
  features: PropFeatureItem[]
  items: PropAdvantageItem[]
}

export interface PropAccountCompareItem {
  id: string
  /** Numeric USD string */
  accountFundsUsd: string
  supportedPlans: string
  maxLoss: string
  dailyMaxLoss: string
  profitSplit: string
  /** Numeric USD string */
  feeUsd: string
}

export interface PropAccountCompareConfig {
  items: PropAccountCompareItem[]
}

export interface PropReviewItem {
  id: string
  avatarUrl: string
  reviewerName: string
  reviewerRole: string
  title: string
  description: string
}

export interface PropReviewsConfig {
  items: PropReviewItem[]
}

export interface PropFaqItem {
  id: string
  question: string
  answer: string
}

export interface PropFaqConfig {
  items: PropFaqItem[]
}

export interface PropSiteLocalizedPayload {
  tdk: PropTdkConfig
  banner: PropBannerConfig
  steps: PropStepsConfig
  advantages: PropAdvantagesConfig
  accountCompare: PropAccountCompareConfig
  reviews: PropReviewsConfig
  faq: PropFaqConfig
}

export type PropPublishStatus = 'DRAFT' | 'PUBLISHED' | 'MODIFIED'

export interface PropSiteConfigDocument {
  version: string
  publishStatus: PropPublishStatus
  publishedAt?: string
  updatedAt?: string
  locales: Record<PropLanguageCode, PropSiteLocalizedPayload>
}

export const PROP_IMAGE_ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png'] as const
export const PROP_BANNER_IMAGE_MAX_BYTES = 500 * 1024
export const PROP_ICON_IMAGE_MAX_BYTES = 100 * 1024

export const PROP_SECTION_LIMITS = {
  bannerImagesMin: 1,
  bannerImagesMax: 5,
  bannerIntervalMin: 1,
  bannerIntervalMax: 30,
  bannerButtonsMax: 2,
  bannerButtonLabelMax: 30,
  stepsNameMax: 100,
  stepsDescMax: 200,
  stepsMax: 4,
  advantagesNameMax: 100,
  advantagesDescMax: 200,
  featuresMax: 4,
  accountCompareMin: 1,
  accountCompareMax: 7,
  accountAmountMaxLen: 10,
  accountTextMaxLen: 20,
  reviewsMin: 1,
  reviewsMax: 20,
  reviewerNameMax: 50,
  reviewerRoleMax: 50,
  reviewTitleMax: 100,
  reviewDescMax: 800,
  faqMin: 1,
  faqMax: 30,
  faqQuestionMax: 400,
  faqAnswerMax: 1000
} as const

export interface PropValidationResult {
  valid: boolean
  errors: string[]
}

export function createEmptyLocalizedPayload(): PropSiteLocalizedPayload {
  return {
    tdk: {
      title: '',
      description: ''
    },
    banner: {
      images: [],
      autoPlay: false,
      intervalSeconds: 5,
      buttons: []
    },
    steps: {
      name: '',
      description: '',
      items: []
    },
    advantages: {
      name: '',
      description: '',
      features: [],
      items: []
    },
    accountCompare: {
      items: []
    },
    reviews: {
      items: []
    },
    faq: {
      items: []
    }
  }
}

export function createEmptyPropSiteDocument(): PropSiteConfigDocument {
  const locales = {} as Record<PropLanguageCode, PropSiteLocalizedPayload>
  for (const lang of PROP_LANGUAGES) {
    locales[lang.code] = createEmptyLocalizedPayload()
  }
  return {
    version: '0',
    publishStatus: 'DRAFT',
    locales
  }
}

export function validatePropImageFile(
  fileName: string,
  sizeBytes: number,
  kind: 'banner' | 'icon' | 'avatar'
): { valid: boolean; message?: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() || ''
  if (!(PROP_IMAGE_ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
    return { valid: false, message: '图片仅支持 jpg / jpeg / png 格式' }
  }
  const limit = kind === 'banner' ? PROP_BANNER_IMAGE_MAX_BYTES : PROP_ICON_IMAGE_MAX_BYTES
  if (sizeBytes > limit) {
    const kb = Math.round(limit / 1024)
    return { valid: false, message: `图片大小不能超过 ${kb} KB` }
  }
  return { valid: true }
}

function isPositiveNumericString(val: string, maxLen: number): boolean {
  const trimmed = val.trim()
  if (!trimmed || trimmed.length > maxLen) return false
  return /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)
}

export function validatePropSection<K extends PropSectionKey>(section: K, data: PropSiteLocalizedPayload[K]): PropValidationResult {
  const errors: string[] = []

  if (section === 'tdk') {
    // TDK fields are optional per prototype spec
    return { valid: true, errors }
  }

  if (section === 'banner') {
    const banner = data as PropBannerConfig
    if (banner.images.length < PROP_SECTION_LIMITS.bannerImagesMin || banner.images.length > PROP_SECTION_LIMITS.bannerImagesMax) {
      errors.push(`顶部 Banner 图片需配置 ${PROP_SECTION_LIMITS.bannerImagesMin}-${PROP_SECTION_LIMITS.bannerImagesMax} 张`)
    }
    if (banner.autoPlay) {
      if (
        !Number.isInteger(banner.intervalSeconds) ||
        banner.intervalSeconds < PROP_SECTION_LIMITS.bannerIntervalMin ||
        banner.intervalSeconds > PROP_SECTION_LIMITS.bannerIntervalMax
      ) {
        errors.push(
          `自动轮播间隔必须为 ${PROP_SECTION_LIMITS.bannerIntervalMin}-${PROP_SECTION_LIMITS.bannerIntervalMax} 之间的正整数（秒）`
        )
      }
    }
    if (banner.buttons.length > PROP_SECTION_LIMITS.bannerButtonsMax) {
      errors.push('最多可添加 2 个按钮')
    }
    banner.buttons.forEach((btn, idx) => {
      if (!btn.label.trim()) {
        errors.push(`Banner 按钮 #${idx + 1} 名称不能为空`)
      } else if (btn.label.trim().length > PROP_SECTION_LIMITS.bannerButtonLabelMax) {
        errors.push(`Banner 按钮 #${idx + 1} 名称不能超过 ${PROP_SECTION_LIMITS.bannerButtonLabelMax} 字`)
      }
      if (!btn.url.trim()) {
        errors.push(`Banner 按钮 #${idx + 1} 跳转链接不能为空`)
      }
    })
    return { valid: errors.length === 0, errors }
  }

  if (section === 'steps') {
    const steps = data as PropStepsConfig
    if (!steps.name.trim() || steps.name.trim().length > PROP_SECTION_LIMITS.stepsNameMax) {
      errors.push(`挑战步骤名称必填且不超过 ${PROP_SECTION_LIMITS.stepsNameMax} 字`)
    }
    if (!steps.description.trim() || steps.description.trim().length > PROP_SECTION_LIMITS.stepsDescMax) {
      errors.push(`挑战步骤描述必填且不超过 ${PROP_SECTION_LIMITS.stepsDescMax} 字`)
    }
    if (steps.items.length === 0 || steps.items.length > PROP_SECTION_LIMITS.stepsMax) {
      errors.push(`挑战步骤数量需在 1-${PROP_SECTION_LIMITS.stepsMax} 个之间`)
    }
    steps.items.forEach((step, idx) => {
      if (!step.title.trim() || step.title.trim().length > PROP_SECTION_LIMITS.stepsNameMax) {
        errors.push(`步骤 #${idx + 1} 名称必填且不超过 ${PROP_SECTION_LIMITS.stepsNameMax} 字`)
      }
      if (!step.description.trim() || step.description.trim().length > PROP_SECTION_LIMITS.stepsDescMax) {
        errors.push(`步骤 #${idx + 1} 描述必填且不超过 ${PROP_SECTION_LIMITS.stepsDescMax} 字`)
      }
    })
    return { valid: errors.length === 0, errors }
  }

  if (section === 'advantages') {
    const adv = data as PropAdvantagesConfig
    if (!adv.name.trim() || adv.name.trim().length > PROP_SECTION_LIMITS.advantagesNameMax) {
      errors.push(`挑战优势名称必填且不超过 ${PROP_SECTION_LIMITS.advantagesNameMax} 字`)
    }
    if (!adv.description.trim() || adv.description.trim().length > PROP_SECTION_LIMITS.advantagesDescMax) {
      errors.push(`挑战优势描述必填且不超过 ${PROP_SECTION_LIMITS.advantagesDescMax} 字`)
    }
    if (adv.features.length > PROP_SECTION_LIMITS.featuresMax) {
      errors.push(`特点配置最多 ${PROP_SECTION_LIMITS.featuresMax} 项`)
    }
    adv.features.forEach((feat, idx) => {
      if (!feat.name.trim() || feat.name.trim().length > PROP_SECTION_LIMITS.advantagesNameMax) {
        errors.push(`特点 #${idx + 1} 名称必填且不超过 ${PROP_SECTION_LIMITS.advantagesNameMax} 字`)
      }
    })
    if (adv.items.length === 0) {
      errors.push('请至少配置 1 项优势配置')
    }
    adv.items.forEach((item, idx) => {
      if (!item.iconUrl.trim()) {
        errors.push(`优势 #${idx + 1} 图标不能为空`)
      }
      if (!item.title.trim() || item.title.trim().length > PROP_SECTION_LIMITS.advantagesNameMax) {
        errors.push(`优势 #${idx + 1} 名称必填且不超过 ${PROP_SECTION_LIMITS.advantagesNameMax} 字`)
      }
      if (!item.description.trim() || item.description.trim().length > PROP_SECTION_LIMITS.advantagesDescMax) {
        errors.push(`优势 #${idx + 1} 描述必填且不超过 ${PROP_SECTION_LIMITS.advantagesDescMax} 字`)
      }
    })
    return { valid: errors.length === 0, errors }
  }

  if (section === 'accountCompare') {
    const compare = data as PropAccountCompareConfig
    if (compare.items.length < PROP_SECTION_LIMITS.accountCompareMin || compare.items.length > PROP_SECTION_LIMITS.accountCompareMax) {
      errors.push(`账户资金对比需配置 ${PROP_SECTION_LIMITS.accountCompareMin}-${PROP_SECTION_LIMITS.accountCompareMax} 项`)
    }
    compare.items.forEach((item, idx) => {
      if (!isPositiveNumericString(item.accountFundsUsd, PROP_SECTION_LIMITS.accountAmountMaxLen)) {
        errors.push(`对比项 #${idx + 1} 账户资金（USD）需为不超过 ${PROP_SECTION_LIMITS.accountAmountMaxLen} 位的数字`)
      }
      if (!isPositiveNumericString(item.feeUsd, PROP_SECTION_LIMITS.accountAmountMaxLen)) {
        errors.push(`对比项 #${idx + 1} 费用（USD）需为不超过 ${PROP_SECTION_LIMITS.accountAmountMaxLen} 位的数字`)
      }
      const textFields: Array<[string, string]> = [
        ['支持方案', item.supportedPlans],
        ['最大亏损', item.maxLoss],
        ['每日最大亏损', item.dailyMaxLoss],
        ['分成比例', item.profitSplit]
      ]
      for (const [label, value] of textFields) {
        if (!value.trim() || value.trim().length > PROP_SECTION_LIMITS.accountTextMaxLen) {
          errors.push(`对比项 #${idx + 1} ${label}必填且不超过 ${PROP_SECTION_LIMITS.accountTextMaxLen} 字`)
        }
      }
    })
    return { valid: errors.length === 0, errors }
  }

  if (section === 'reviews') {
    const reviews = data as PropReviewsConfig
    if (reviews.items.length < PROP_SECTION_LIMITS.reviewsMin || reviews.items.length > PROP_SECTION_LIMITS.reviewsMax) {
      errors.push(`用户评价需配置 ${PROP_SECTION_LIMITS.reviewsMin}-${PROP_SECTION_LIMITS.reviewsMax} 项`)
    }
    reviews.items.forEach((item, idx) => {
      if (!item.avatarUrl.trim()) errors.push(`评价 #${idx + 1} 头像不能为空`)
      if (!item.reviewerName.trim() || item.reviewerName.trim().length > PROP_SECTION_LIMITS.reviewerNameMax) {
        errors.push(`评价 #${idx + 1} 评价人名称必填且不超过 ${PROP_SECTION_LIMITS.reviewerNameMax} 字`)
      }
      if (!item.reviewerRole.trim() || item.reviewerRole.trim().length > PROP_SECTION_LIMITS.reviewerRoleMax) {
        errors.push(`评价 #${idx + 1} 评价人职位必填且不超过 ${PROP_SECTION_LIMITS.reviewerRoleMax} 字`)
      }
      if (!item.title.trim() || item.title.trim().length > PROP_SECTION_LIMITS.reviewTitleMax) {
        errors.push(`评价 #${idx + 1} 标题必填且不超过 ${PROP_SECTION_LIMITS.reviewTitleMax} 字`)
      }
      if (!item.description.trim() || item.description.trim().length > PROP_SECTION_LIMITS.reviewDescMax) {
        errors.push(`评价 #${idx + 1} 描述必填且不超过 ${PROP_SECTION_LIMITS.reviewDescMax} 字`)
      }
    })
    return { valid: errors.length === 0, errors }
  }

  if (section === 'faq') {
    const faq = data as PropFaqConfig
    if (faq.items.length < PROP_SECTION_LIMITS.faqMin || faq.items.length > PROP_SECTION_LIMITS.faqMax) {
      errors.push(`常见问题需配置 ${PROP_SECTION_LIMITS.faqMin}-${PROP_SECTION_LIMITS.faqMax} 项`)
    }
    faq.items.forEach((item, idx) => {
      if (!item.question.trim() || item.question.trim().length > PROP_SECTION_LIMITS.faqQuestionMax) {
        errors.push(`问题 #${idx + 1} 标题必填且不超过 ${PROP_SECTION_LIMITS.faqQuestionMax} 字`)
      }
      if (!item.answer.trim() || item.answer.trim().length > PROP_SECTION_LIMITS.faqAnswerMax) {
        errors.push(`问题 #${idx + 1} 解答必填且不超过 ${PROP_SECTION_LIMITS.faqAnswerMax} 字`)
      }
    })
    return { valid: errors.length === 0, errors }
  }

  return { valid: true, errors }
}

export function validatePropSiteLocalizedPayload(payload: PropSiteLocalizedPayload): PropValidationResult {
  const sections: PropSectionKey[] = ['tdk', 'banner', 'steps', 'advantages', 'accountCompare', 'reviews', 'faq']
  const allErrors: string[] = []
  for (const section of sections) {
    const res = validatePropSection(section, payload[section])
    allErrors.push(...res.errors)
  }
  return { valid: allErrors.length === 0, errors: allErrors }
}

/**
 * Extracts only the translatable fields for a given section when invoking `机翻至其他语言`.
 * Banner images and carousel settings are explicitly excluded per prototype spec.
 */
export function extractTranslatableSectionFields<K extends PropSectionKey>(
  section: K,
  data: PropSiteLocalizedPayload[K]
): Record<string, unknown> {
  if (section === 'banner') {
    const banner = data as PropBannerConfig
    return {
      buttons: banner.buttons.map((b) => ({ id: b.id, label: b.label, url: b.url }))
    }
  }
  if (section === 'advantages') {
    const adv = data as PropAdvantagesConfig
    return {
      name: adv.name,
      description: adv.description,
      features: adv.features.map((f) => ({ id: f.id, name: f.name })),
      items: adv.items.map((item) => ({ id: item.id, title: item.title, description: item.description }))
    }
  }
  if (section === 'reviews') {
    const reviews = data as PropReviewsConfig
    return {
      items: reviews.items.map((item) => ({
        id: item.id,
        reviewerName: item.reviewerName,
        reviewerRole: item.reviewerRole,
        title: item.title,
        description: item.description
      }))
    }
  }
  return { ...(data as unknown as Record<string, unknown>) }
}

export function moveArrayItem<T>(list: readonly T[], index: number, direction: 'up' | 'down'): T[] {
  const target = direction === 'up' ? index - 1 : index + 1
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return [...list]
  }
  const copy = [...list]
  const [moved] = copy.splice(index, 1)
  copy.splice(target, 0, moved)
  return copy
}
