export const workspace = {
  headerHeight: 56,
  tabsHeight: 44,
  siderWidth: 232,
  header: '#ffffff',
  headerSelected: '#eff6ff',
  headerHover: '#f1f5f9',
  sider: '#ffffff',
  siderSelected: '#eff6ff',
  siderHover: '#f1f5f9',
  canvas: '#f8fafc',
  border: '#e2e8f0',
  text: '#334155',
  textSelected: '#2563eb'
} as const

export const workspaceDark = {
  header: '#0b1120',
  headerSelected: 'rgba(59, 130, 246, 0.26)',
  headerHover: 'rgba(255, 255, 255, 0.08)',
  sider: '#0f172a',
  siderSelected: 'rgba(59, 130, 246, 0.16)',
  siderHover: 'rgba(255, 255, 255, 0.06)',
  canvas: '#0b1120',
  border: '#1e293b',
  text: '#cbd5e1',
  textSelected: '#60a5fa'
} as const

export function workspaceTokens(palette: typeof workspace | typeof workspaceDark) {
  return {
    header: {
      colorBgHeader: palette.header,
      colorHeaderTitle: palette.text,
      colorTextMenu: palette.text,
      colorTextMenuSelected: palette.textSelected,
      colorTextMenuActive: palette.textSelected,
      colorBgMenuItemSelected: palette.headerSelected,
      colorBgMenuItemHover: palette.headerHover,
      colorTextRightActionsItem: palette.text,
      colorBgRightActionsItemHover: palette.headerHover
    },
    sider: {
      colorMenuBackground: palette.sider,
      colorTextMenu: palette.text,
      colorTextMenuSelected: palette.textSelected,
      colorTextSubMenuSelected: palette.textSelected,
      colorBgMenuItemSelected: palette.siderSelected,
      colorBgMenuItemHover: palette.siderHover
    }
  }
}
