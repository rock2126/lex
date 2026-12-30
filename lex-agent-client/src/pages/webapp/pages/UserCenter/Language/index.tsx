import { useState } from 'react'

import Iconfont from '@/components/Base/Iconfont'
import { ILanguage, LanguageMap, SUPPORTED_LANGUAGES } from '@/constants/enum'
import { useTheme } from '@/context/themeProvider'
import { TextField } from '@/pages/webapp/components/Base/Form/TextField'
import Header from '@/pages/webapp/components/Base/Header'
import { View } from '@/pages/webapp/components/Base/View'
import { useI18n } from '@/pages/webapp/hooks/useI18n'
import BasicLayout from '@/pages/webapp/layouts/BasicLayout'
import { navigateTo } from '@/pages/webapp/utils/navigator'

export function LngList({ search = '', onSelect }: { search?: string; onSelect?: () => void }) {
  const { loadLocale, locale, t } = useI18n()
  const { theme } = useTheme()
  const query = search.trim().toLowerCase()
  const languages = (SUPPORTED_LANGUAGES as readonly ILanguage[]).filter(
    (code) => code.toLowerCase().includes(query) || LanguageMap[code].label.toLowerCase().includes(query)
  )

  return (
    <div className="flex flex-col gap-2">
      {languages.map((code) => {
        const { label, icon } = LanguageMap[code]
        const active = locale === code
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            lang={code}
            className="flex w-full min-h-[52px] items-center gap-2 rounded-lg border px-3 text-left text-base"
            style={{
              backgroundColor: theme.colors.backgroundColor.heavy,
              borderColor: active ? theme.colors.textColor.primary : theme.colors.borderColor.weak,
              color: theme.colors.textColor.primary
            }}
            onClick={() => {
              if (!active) loadLocale(code)
              onSelect?.()
            }}
          >
            <span aria-hidden="true" className="text-xl">
              {icon}
            </span>
            <span className="flex-1">{label}</span>
            {active && <Iconfont name="danchuang-xuanzhong" size={26} />}
          </button>
        )
      })}
      {!languages.length && <div className="text-center">{t('common.noData')}</div>}
    </div>
  )
}

export default function Language() {
  const { t } = useI18n()
  const { theme } = useTheme()
  const [search, setSearch] = useState('')

  return (
    <BasicLayout bgColor="secondary" headerColor={theme.colors.backgroundColor.secondary} style={{ paddingLeft: 14, paddingRight: 14 }}>
      <Header title={t('app.pageTitle.Language')} onBack={() => navigateTo('/app/user-center')} />
      <View style={{ marginTop: 10 }}>
        <TextField
          RightAccessory={({ style }) => (
            <View className="mr-2" style={style}>
              <Iconfont name="hangqing-sousuo" size={20} />
            </View>
          )}
          height={44}
          value={search}
          placeholder={t('common.operate.Search')}
          onChange={setSearch}
          containerStyle={{ marginBottom: 14 }}
        />
      </View>
      <LngList search={search} onSelect={() => setSearch('')} />
    </BasicLayout>
  )
}
