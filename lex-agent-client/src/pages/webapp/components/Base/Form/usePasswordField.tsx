import { useCallback, useState } from 'react'

import Iconfont from '@/components/Base/Iconfont'
import { useI18n } from '@/pages/webapp/hooks/useI18n'

import type { TextFieldAccessoryProps } from './TextField'

export function usePasswordField() {
  const [visible, setVisible] = useState(false)
  const { t } = useI18n()
  const label = visible ? t('agencyMobile.hidePassword') : t('agencyMobile.showPassword')
  const RightAccessory = useCallback(
    ({ style, className }: TextFieldAccessoryProps) => (
      <button
        type="button"
        className={'agency-auth-password ' + className}
        style={style}
        aria-label={label}
        onClick={() => setVisible((value) => !value)}
      >
        <Iconfont name={visible ? 'chakanmima' : 'biyan'} size={32} />
      </button>
    ),
    [visible, label]
  )

  return { type: visible ? 'text' : 'password', RightAccessory }
}
