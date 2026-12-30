import { useModel } from '@umijs/max'

import { useTheme } from '@/context/themeProvider'
import { push } from '@/utils/navigator'
import { platformAssetUrl } from '@/utils/platformAsset'

export default function Logo() {
  const { theme } = useTheme()
  const { sidebarCollapsed } = useModel('global')
  return (
    <span className="crm-brand" data-collapsed={sidebarCollapsed} onClick={() => push('/')}>
      <img src={platformAssetUrl(theme === 'dark' ? 'img/pc-logo-dark.svg' : 'img/pc-logo.svg')} alt="logo" />
    </span>
  )
}
