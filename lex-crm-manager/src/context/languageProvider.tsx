import { getLocale, history, setLocale } from '@umijs/max'
import { ConfigProvider, setDefaultConfig } from 'antd-mobile'
import enUS from 'antd-mobile/es/locales/en-US'
import zhCN from 'antd-mobile/es/locales/zh-CN'
import zhTW from 'antd-mobile/es/locales/zh-TW'
import { createContext, useContext, useEffect, useState } from 'react'

import { ILanguage, SUPPORTED_LANGUAGES } from '@/constants/enum'
import { KEY_TEMP_LNG } from '@/constants/index'
import { getBrowerLng, getPathname, getPathnameLng, replacePathnameLng } from '@/utils/navigator'
import { supportPath } from '@/utils/supportNavigation'

const mobileLocales = {
  'en-US': enUS,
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

function initialLanguage(): ILanguage {
  const { pathnameLng, hasPathnameLng } = getPathnameLng()
  if (hasPathnameLng) return pathnameLng as ILanguage
  const saved = localStorage.getItem('umi_locale')
  return (saved && SUPPORTED_LANGUAGES.includes(saved) ? saved : getBrowerLng().locationLng) as ILanguage
}

export const LanguageProvider = ({ children }: { children: JSX.Element }): JSX.Element => {
  const [lng, setLng] = useState(initialLanguage)
  const [count, setCount] = useState(0)

  useEffect(() => {
    // Umi compares against storage before notifying its subscribers.
    if (getLocale() !== lng) setLocale(lng, false)
    localStorage.setItem('umi_locale', lng)
    document.documentElement.lang = lng
    setDefaultConfig({ locale: mobileLocales[lng] })
    const { pathname, search, hash } = window.location
    const next = replacePathnameLng(pathname, lng) + search + hash
    if (pathname !== '/' && next !== pathname + search + hash) history.replace(next, history.location.state)
  }, [lng])

  useEffect(
    () =>
      history.listen(({ action, location }) => {
        if (action !== 'POP' || getPathname(location.pathname) !== supportPath) return
        const path = replacePathnameLng(location.pathname, lng)
        if (path !== location.pathname) history.replace(path + location.search + location.hash, location.state)
      }),
    [lng]
  )

  const changeLanguages = (language: ILanguage) => {
    if (!SUPPORTED_LANGUAGES.includes(language) || language === lng) return
    sessionStorage.setItem(KEY_TEMP_LNG, language)
    if (getPathname() !== supportPath) {
      const { pathname, search, hash } = history.location
      window.history.replaceState(window.history.state, '', replacePathnameLng(pathname, language) + search + hash)
      setLocale(language, true)
      return
    }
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
