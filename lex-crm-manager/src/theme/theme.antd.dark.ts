import type { ThemeConfig } from 'antd'

import { colorBrandPrimary, fontFamily } from './theme.config'
import { workspaceDark } from './workspace'

/** Clean modern Fintech CRM Dark Theme tokens (Slate / Obsidian palette) */
const darkTheme: ThemeConfig = {
  token: {
    colorPrimary: workspaceDark.textSelected,
    colorInfo: '#3b82f6',
    colorLink: '#93c5fd',
    colorLinkHover: '#bfdbfe',
    colorPrimaryText: '#60a5fa',
    colorPrimaryTextHover: '#93c5fd',
    colorPrimaryBg: 'rgba(59, 130, 246, 0.16)',
    colorPrimaryBorder: 'rgba(96, 165, 250, 0.36)',
    fontFamily,
    fontSize: 14,
    borderRadius: 8,
    borderRadiusLG: 10,
    borderRadiusSM: 6,
    colorBgBase: '#0b1120',
    colorBgLayout: '#0b1120',
    colorBgContainer: '#111827',
    colorBgElevated: '#162032',
    colorBorder: '#26354d',
    colorBorderSecondary: '#1e293b',
    colorText: '#f1f5f9',
    colorTextSecondary: '#cbd5e1',
    colorTextTertiary: '#94a3b8',
    colorTextQuaternary: '#94a3b8',
    colorTextPlaceholder: '#94a3b8',
    colorIcon: '#94a3b8',
    colorIconHover: '#f8fafc',
    boxShadowSecondary: '0 10px 28px rgba(0, 0, 0, 0.45)'
  },
  components: {
    Menu: {
      darkItemBg: workspaceDark.sider,
      darkSubMenuItemBg: workspaceDark.sider,
      darkPopupBg: workspaceDark.sider,
      darkItemColor: workspaceDark.text,
      darkItemSelectedColor: workspaceDark.textSelected,
      darkItemSelectedBg: workspaceDark.siderSelected,
      darkItemHoverBg: workspaceDark.siderHover,
      darkItemHoverColor: '#f1f5f9'
    },
    Table: {
      cellPaddingBlock: 11,
      cellPaddingInline: 14,
      headerBg: '#162032',
      headerColor: '#cbd5e1',
      headerSplitColor: '#243247',
      borderColor: '#1e293b',
      rowHoverBg: '#1b273b',
      headerBorderRadius: 10
    },
    Tree: {
      nodeSelectedBg: 'rgba(59, 130, 246, 0.2)',
      nodeHoverBg: '#162032'
    },
    Typography: {
      colorSuccessText: '#34d399',
      colorWarningText: '#fbbf24',
      colorErrorText: '#fca5a5'
    },
    Tag: {
      geekblue7: '#7f9ef3',
      purple7: '#ab7ae0',
      colorInfo: '#93c5fd',
      colorSuccess: '#34d399',
      colorError: '#fca5a5',
      colorWarning: '#fbbf24',
      defaultBg: '#162032',
      defaultColor: '#cbd5e1'
    },
    Card: {
      borderRadiusLG: 10,
      colorBgContainer: '#111827'
    },
    Radio: {
      buttonSolidCheckedBg: colorBrandPrimary,
      buttonSolidCheckedHoverBg: '#1d4ed8',
      buttonSolidCheckedActiveBg: '#1e40af'
    },
    Button: {
      defaultHoverColor: '#93c5fd',
      defaultHoverBorderColor: '#93c5fd',
      defaultActiveColor: '#bfdbfe',
      defaultActiveBorderColor: '#bfdbfe',
      colorPrimary: colorBrandPrimary,
      colorPrimaryHover: '#1d4ed8',
      colorPrimaryActive: '#1e40af',
      borderRadius: 7,
      controlHeight: 34,
      fontWeight: 500
    },
    Input: {
      borderRadius: 7,
      controlHeight: 34
    },
    Select: {
      borderRadius: 7,
      controlHeight: 34
    },
    Form: {
      itemMarginBottom: 16
    }
  }
}

export default darkTheme
