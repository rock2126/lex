export interface BrandThemeTokens {
  brandPrimary: string
  brandHover: string
  brandPress: string
  textBrand: string
}

export interface BrandSettingsConfig {
  /** 公司 LOGO 浅色 (72 x 80) */
  logoLightUrl: string
  /** 公司 LOGO 深色 (72 x 80) */
  logoDarkUrl: string
  /** 登录页 LOGO (96 x 96) */
  loginLogoUrl: string
  /** 后台名称（同步更新左侧菜单标题、欢迎语与浏览器页签标题） */
  systemTitle: string
  /** 浅色模式主题变量 (:root) */
  lightTheme: BrandThemeTokens
  /** 深色模式主题变量 (html.dark) */
  darkTheme: BrandThemeTokens
  /** im-manager 客服品牌标识（可选联动 /desk/brand） */
  imBrandCode?: string
  /** im-manager AI 客服开关（联动 /desk/brand） */
  imAiEnabled?: boolean
  updatedAt?: string
  updatedBy?: string
}

export const DEFAULT_BRAND_SETTINGS: BrandSettingsConfig = {
  logoLightUrl: '',
  logoDarkUrl: '',
  loginLogoUrl: '',
  systemTitle: 'LEX CRM Manager',
  lightTheme: {
    brandPrimary: '#1677FF',
    brandHover: '#4096FF',
    brandPress: '#0958D9',
    textBrand: '#1677FF'
  },
  darkTheme: {
    brandPrimary: '#1668DC',
    brandHover: '#3C89E8',
    brandPress: '#1554AD',
    textBrand: '#3C89E8'
  },
  imBrandCode: 'default',
  imAiEnabled: false
}

export const BRAND_LOGO_ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'svg', 'webp'] as const
export const BRAND_LOGO_MAX_BYTES = 500 * 1024
export const BRAND_TITLE_MAX_LENGTH = 64

const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_REGEX.test(value.trim())
}

export function previewLabelColor(background: string): string {
  if (!isValidHexColor(background)) return 'inherit'
  const raw = background.trim().slice(1)
  const hex = raw.length === 3 ? [...raw].map((digit) => digit + digit).join('') : raw
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff'
}

export interface BrandValidationResult {
  valid: boolean
  message?: string
}

export function validateBrandLogoFile(fileName: string, sizeBytes: number): BrandValidationResult {
  const ext = fileName.split('.').pop()?.toLowerCase() || ''
  if (!(BRAND_LOGO_ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
    return {
      valid: false,
      message: `Logo 文件仅支持 ${BRAND_LOGO_ALLOWED_EXTENSIONS.join('/')} 格式`
    }
  }
  if (sizeBytes > BRAND_LOGO_MAX_BYTES) {
    return {
      valid: false,
      message: 'Logo 文件大小不能超过 500 KB'
    }
  }
  return { valid: true }
}

export function validateBrandSettings(config: BrandSettingsConfig): BrandValidationResult {
  const title = config.systemTitle.trim()
  if (!title) {
    return { valid: false, message: '请输入后台名称' }
  }
  if (title.length > BRAND_TITLE_MAX_LENGTH) {
    return { valid: false, message: `后台名称不能超过 ${BRAND_TITLE_MAX_LENGTH} 个字符` }
  }

  const tokenChecks: Array<[string, string]> = [
    ['浅色主色 (--brand-primary)', config.lightTheme.brandPrimary],
    ['浅色悬浮色 (--brand-hover)', config.lightTheme.brandHover],
    ['浅色按压色 (--brand-press)', config.lightTheme.brandPress],
    ['浅色品牌文字色 (--text-brand)', config.lightTheme.textBrand],
    ['深色主色 (--brand-primary)', config.darkTheme.brandPrimary],
    ['深色悬浮色 (--brand-hover)', config.darkTheme.brandHover],
    ['深色按压色 (--brand-press)', config.darkTheme.brandPress],
    ['深色品牌文字色 (--text-brand)', config.darkTheme.textBrand]
  ]

  for (const [label, value] of tokenChecks) {
    if (!isValidHexColor(value)) {
      return { valid: false, message: `${label} 必须为合法 HEX 色值（如 #1677FF）` }
    }
  }
  return { valid: true }
}

export function generateBrandThemeCss(config: BrandSettingsConfig): string {
  return [
    ':root {',
    `  --brand-primary: ${config.lightTheme.brandPrimary};`,
    `  --brand-hover: ${config.lightTheme.brandHover};`,
    `  --brand-press: ${config.lightTheme.brandPress};`,
    `  --text-brand: ${config.lightTheme.textBrand};`,
    '}',
    '',
    'html.dark {',
    `  --brand-primary: ${config.darkTheme.brandPrimary};`,
    `  --brand-hover: ${config.darkTheme.brandHover};`,
    `  --brand-press: ${config.darkTheme.brandPress};`,
    `  --text-brand: ${config.darkTheme.textBrand};`,
    '}'
  ].join('\n')
}
