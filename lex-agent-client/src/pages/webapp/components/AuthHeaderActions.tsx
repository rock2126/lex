import { CustomerServiceOutlined, GlobalOutlined } from '@ant-design/icons'
import { useRef } from 'react'

import { useTheme } from '@/context/themeProvider'
import { goKefu } from '@/utils/navigator'

import { useI18n } from '../hooks/useI18n'
import { LngList } from '../pages/UserCenter/Language'
import SheetModal, { SheetRef } from './Base/SheetModal'

export default function AuthHeaderActions() {
  const { t } = useI18n()
  const { theme, toggleTheme } = useTheme()
  const sheetRef = useRef<SheetRef>(null)
  const language = t('agency.language')
  return (
    <div className="agency-auth-actions">
      <button type="button" onClick={toggleTheme} aria-label={t(theme.isDark ? 'agency.switchToLight' : 'agency.switchToDark')}>
        <svg
          aria-hidden="true"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {theme.isDark ? (
            <>
              <circle cx="12" cy="12" r="4.4" />
              <path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" />
            </>
          ) : (
            <path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z" />
          )}
        </svg>
      </button>
      <button type="button" aria-label={language} aria-haspopup="dialog" onClick={() => sheetRef.current?.sheet.present()}>
        <GlobalOutlined />
      </button>
      <button type="button" aria-label={t('mt.zaixiankefu')} onClick={goKefu}>
        <CustomerServiceOutlined />
      </button>
      <SheetModal ref={sheetRef} title={language} aria-label={language} autoHeight hiddenFooter>
        <div className="px-[14px] pb-4">
          <LngList onSelect={() => sheetRef.current?.sheet.dismiss()} />
        </div>
      </SheetModal>
    </div>
  )
}
