import type { ThemeConfig } from 'antd'

import { colorBrandPrimary, colorTextWeak, fontFamily, lightTheme } from './theme.config'

const themeConfig: ThemeConfig = {
  token: {
    colorPrimary: colorBrandPrimary,
    colorInfo: colorBrandPrimary,
    colorLink: colorBrandPrimary,
    colorLinkHover: '#1d4ed8',
    colorPrimaryHover: '#1d4ed8',
    colorTextPlaceholder: colorTextWeak,
    fontFamily,
    fontSize: 14,
    borderRadius: 8,
    borderRadiusLG: 10,
    borderRadiusSM: 6,
    colorBgLayout: '#f8fafc',
    colorBgContainer: '#ffffff',
    colorBorder: '#e2e8f0',
    colorBorderSecondary: '#edf2f7',
    colorText: '#0f172a',
    colorTextSecondary: '#475569',
    colorTextTertiary: '#64748b',
    boxShadowSecondary: '0 6px 20px rgba(15, 23, 42, 0.08)',
    motion: false
  },
  components: {
    Table: {
      cellPaddingBlock: 11,
      cellPaddingInline: 14,
      headerBg: '#f8fafc',
      headerColor: '#475569',
      headerSplitColor: '#e2e8f0',
      borderColor: '#edf2f7',
      rowHoverBg: '#f8fbff',
      headerBorderRadius: 10
    },
    Typography: {
      colorSuccessText: lightTheme['--color-green'],
      colorWarningText: lightTheme['--color-yellow'],
      colorErrorText: lightTheme['--color-red']
    },
    Card: {
      borderRadiusLG: 12,
      headerBg: 'transparent'
    },
    Button: {
      borderRadius: 8,
      controlHeight: 36,
      fontWeight: 500
    },
    Input: {
      borderRadius: 8,
      controlHeight: 36
    },
    Select: {
      borderRadius: 8,
      controlHeight: 36
    },
    Dropdown: {
      zIndexPopup: 1020
    },
    Form: {
      itemMarginBottom: 16
    },
    Tabs: {
      itemHoverColor: colorBrandPrimary,
      itemActiveColor: colorBrandPrimary,
      itemSelectedColor: colorBrandPrimary,
      inkBarColor: colorBrandPrimary
    }
  }
}

export default themeConfig
