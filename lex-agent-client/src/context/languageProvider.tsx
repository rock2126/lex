import { getLocale, history, setLocale } from '@umijs/max'
import { ConfigProvider, setDefaultConfig } from 'antd-mobile'
import enUS from 'antd-mobile/es/locales/en-US'
import viVN from 'antd-mobile/es/locales/vi-VN'
import zhCN from 'antd-mobile/es/locales/zh-CN'
import zhTW from 'antd-mobile/es/locales/zh-TW'
import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react'

import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import 'dayjs/locale/zh-tw'
import 'dayjs/locale/vi'
import type { ILanguage } from '@/constants/enum'
import { isAgentLanguage } from '@/utils/agentLocale'
import { KEY_TEMP_LNG } from '@/constants/index'
import { currentLanguage, replacePathnameLng } from '@/utils/navigator'

const mobileLocales: Record<ILanguage, typeof enUS> = {
  'en-US': enUS,
  'vi-VN': { ...viVN, Calendar: { ...viVN.Calendar, markItems: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] } },
  'zh-CN': zhCN,
  'zh-TW': zhTW
}

interface ILanguageContextProps {
  lng: ILanguage
  count: number
  isTW: boolean
  setLng: (language: ILanguage) => void
}

export const LanguageContext = createContext<ILanguageContextProps>({} as ILanguageContextProps)

export const LanguageProvider = ({ children }: { children: JSX.Element }): JSX.Element => {
  const [lng, setLng] = useState(currentLanguage)
  const [count, setCount] = useState(0)

  useLayoutEffect(() => {
    // Umi compares against storage before notifying its subscribers.
    if (getLocale() !== lng) setLocale(lng, false)
    localStorage.setItem('umi_locale', lng)
    document.documentElement.lang = lng
    dayjs.locale({ 'zh-CN': 'zh-cn', 'zh-TW': 'zh-tw', 'en-US': 'en', 'vi-VN': 'vi' }[lng])
    setDefaultConfig({ locale: mobileLocales[lng] })
    const { pathname, search, hash } = window.location
    const next = replacePathnameLng(pathname, lng) + search + hash
    if (pathname !== '/' && next !== pathname + search + hash) history.replace(next, history.location.state)
  }, [lng])

  useEffect(
    () =>
      history.listen(({ location, action }) => {
        if (action !== 'POP') return
        const selected = location.pathname.split('/')[1]
        if (isAgentLanguage(selected) && selected !== lng) {
          setLng(selected)
          setCount((value) => value + 1)
        }
      }),
    [lng]
  )

  const changeLanguages = (language: ILanguage) => {
    if (!isAgentLanguage(language) || language === lng) return
    sessionStorage.setItem(KEY_TEMP_LNG, language)
    setCount((value) => value + 1)
    setLng(language)
  }

  return (
    <LanguageContext.Provider value={{ lng, count, isTW: lng === 'zh-TW', setLng: changeLanguages }}>
      <ConfigProvider locale={mobileLocales[lng]}>{children}</ConfigProvider>
    </LanguageContext.Provider>
  )
}

export const useLang = () => useContext(LanguageContext)
