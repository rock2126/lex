import { ProLayoutProps } from '@ant-design/pro-components'

import { ICONFONT_URL } from '../src/constants'
import { colorBrandPrimary } from '../src/theme/theme.config'
import { workspace, workspaceTokens } from '../src/theme/workspace'

const Settings: ProLayoutProps & { pwa?: boolean; logo?: string } = {
  navTheme: 'light',
  colorPrimary: colorBrandPrimary,
  layout: 'mix',
  splitMenus: false,
  contentWidth: 'Fluid',
  fixedHeader: true,
  fixSiderbar: true,
  colorWeak: false,
  title: '',
  pwa: true,
  iconfontUrl: ICONFONT_URL,
  token: workspaceTokens(workspace)
}

export default Settings
