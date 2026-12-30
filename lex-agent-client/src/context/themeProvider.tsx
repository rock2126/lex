import { ConfigProvider, theme } from 'antd'
import { ClassValue } from 'clsx'
import { cloneDeep, merge } from 'lodash'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'

import { mobileLightTheme } from '@/pages/webapp/theme/theme.config'
import { mobileDarkTheme } from '@/pages/webapp/theme/theme.config.dark'
import themeColor from '@/theme/theme.antd'
import themeDarkColor from '@/theme/theme.antd.dark'
import { showInsetEffect } from '@/utils/antdWave'
import { cn } from '@/utils/cn'
import { STORAGE_GET_THEME, STORAGE_SET_THEME } from '@/utils/storage'

import { useEnv } from './envProvider'
const { defaultAlgorithm, darkAlgorithm } = theme

export type IThemeMode = 'light' | 'dark'
export type IDirection =
  /** 0绿涨红跌 */
  | 0
  /** 红涨绿跌 */
  | 1

interface IThemeContextProps {
  /** 主题变量 */
  theme: {
    /**antd主题变量 */
    themeToken: typeof themeColor
    /** 主题颜色 */
    colors: typeof mobileLightTheme
    /** 0绿涨红跌 1 红涨绿跌 */
    direction: IDirection
    /** 涨 颜色 */
    up: string
    /** 跌 颜色 */
    down: string
    /** 用戶配置的主题模式 */
    mode: IThemeMode
    /** 是否是黑色主题 */
    isDark: boolean
  }
  /**交易页面主题色 */
  tradeTheme: IThemeMode
  /**设置主题 */
  setMode: (theme: IThemeMode) => void
  /**切换主题色 */
  toggleTheme: () => void
  /**className工具方法 */
  cn: (...inputs: ClassValue[]) => any
  /**设置0绿涨红跌 1红涨绿跌 */
  setDirection: (key: IDirection) => void
}

interface IProps {
  children: JSX.Element
}

function getInitialTheme(): IThemeMode {
  try {
    const saved = STORAGE_GET_THEME()
    if (saved === 'dark' || saved === 'light') {
      return saved
    }
  } catch {
    // ignore storage errors
  }
  return 'light'
}

export const ThemeContext = createContext<IThemeContextProps>({} as IThemeContextProps)

export const ThemeProvider = ({ children }: IProps): JSX.Element => {
  const [mode, setMode] = useState<IThemeMode>(getInitialTheme)
  const [tradeTheme] = useState<IThemeMode>(getInitialTheme)
  const [direction, setDirection] = useState<any>(0)
  const { isPc, isMobileOrIpad } = useEnv()

  const theme = useMemo(() => {
    const themeToken = mode === 'dark' ? themeDarkColor : themeColor
    const mobileColors = cloneDeep(mode === 'dark' ? mobileDarkTheme : mobileLightTheme)
    const colors = isPc ? merge(mobileColors, themeToken.token || {}) : mobileColors

    return {
      themeToken,
      colors,
      direction,
      up: direction === 1 ? 'var(--color-red)' : 'var(--color-green)',
      down: direction === 1 ? 'var(--color-green)' : 'var(--color-red)',
      mode,
      isDark: mode === 'dark'
    }
  }, [mode, direction, isPc])

  const setMobileThemeMode = (resolved: IThemeMode) => {
    if (isMobileOrIpad) {
      document.documentElement.setAttribute('data-mode', resolved === 'light' ? 'h5-light' : 'h5-dark')
    } else if (isPc) {
      document.documentElement.removeAttribute('data-mode')
    }
  }

  const applyThemeClass = (nextMode: IThemeMode) => {
    const resolved: IThemeMode = nextMode === 'dark' ? 'dark' : 'light'
    document.documentElement.className = resolved
    document.documentElement.setAttribute('data-prefers-color-scheme', resolved)
    document.body.style.background = 'var(--bg-base-gray)'
    setMobileThemeMode(resolved)
  }

  useEffect(() => {
    applyThemeClass(mode)
  }, [mode, isPc, isMobileOrIpad])

  const handleSetTheme = (nextMode: IThemeMode) => {
    const resolved: IThemeMode = nextMode === 'dark' ? 'dark' : 'light'
    STORAGE_SET_THEME(resolved)
    setMode(resolved)
    applyThemeClass(resolved)
  }

  const values = {
    theme,
    cn,
    tradeTheme,
    setDirection,
    toggleTheme: () => {
      handleSetTheme(mode === 'dark' ? 'light' : 'dark')
    },
    setMode: (nextMode: IThemeMode) => {
      if (nextMode) {
        handleSetTheme(nextMode)
      }
    }
  } as IThemeContextProps

  return (
    <ThemeContext.Provider value={values}>
      <ConfigProvider
        theme={{
          ...theme.themeToken,
          cssVar: true,
          algorithm: mode === 'dark' ? darkAlgorithm : defaultAlgorithm
        }}
        warning={{ strict: false }}
        wave={{
          showEffect: showInsetEffect
        }}
        button={{
          autoInsertSpace: false
        }}
      >
        {children}
      </ConfigProvider>
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
