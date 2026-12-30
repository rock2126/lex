import './AuthLayout.less'

import { ArrowLeftOutlined, LoadingOutlined } from '@ant-design/icons'
import { history } from '@umijs/max'
import type { ReactNode } from 'react'

import { useEnv } from '@/context/envProvider'
import { useTheme } from '@/context/themeProvider'
import { getEnv } from '@/env'

import AuthHeaderActions from '../components/AuthHeaderActions'
import { useI18n } from '../hooks/useI18n'
import BasicLayout from './BasicLayout'

type Props = {
  title: string
  description?: string
  back?: boolean | (() => void)
  loading?: boolean
  children: ReactNode
}

export default function AuthLayout({ title, description, back, loading, children }: Props) {
  const { t, locale } = useI18n()
  const { theme } = useTheme()
  const { isRNWebview } = useEnv()
  const brand = getEnv().name || 'LEX'
  return (
    <BasicLayout className="agency-auth" headerColor={theme.isDark ? '#0b1320' : '#f7faff'}>
      <main className="agency-auth-shell" lang={locale} aria-busy={loading}>
        <header>
          {back && !isRNWebview && (
            <button type="button" aria-label={t('common.back')} onClick={() => (typeof back === 'function' ? back() : history.back())}>
              <ArrowLeftOutlined />
            </button>
          )}
          <img src={theme.isDark ? '/platform/img/pc-logo-dark.svg' : '/platform/img/pc-logo.svg'} alt={brand} />
          {!isRNWebview && <AuthHeaderActions />}
        </header>
        <div className="agency-auth-content">
          <h1>{title}</h1>
          {description && <p>{description}</p>}
          <div className="agency-auth-fields">{children}</div>
        </div>
        <footer>
          {brand} © {new Date().getFullYear()} <span>{t('ui.cookies')}</span>
        </footer>
        {loading && (
          <div className="agency-auth-loading" role="status" aria-label={t('agency.loading')}>
            <LoadingOutlined />
          </div>
        )}
      </main>
    </BasicLayout>
  )
}
