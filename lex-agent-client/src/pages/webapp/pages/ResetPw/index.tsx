import type { ReactElement } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { MOBILE_LOGIN_PAGE } from '@/constants'
import { getAreaCode } from '@/services/api/common'
import { push, replace } from '@/utils/navigator'
import { useLocation } from '@umijs/max'
import Button from '../../components/Base/Button'
import { useI18n } from '../../hooks/useI18n'
import AuthLayout from '../../layouts/AuthLayout'
import Section from './Section'

export const FOOTER_BOTTOM = 100

export type WELCOME_STEP_TYPES = 'register'

interface SECTION_TYPE {
  // header: ReactElement
  section: ReactElement
}

type RecordType = {
  [key in WELCOME_STEP_TYPES]?: SECTION_TYPE // 假设值是字符串类型
}

export interface TypeSection {
  goback: () => void
  submit?: () => void
}

export interface SectionProps {
  setSection: any
  username: any
  setUsername: any
  password: any
  setSubTitle?: any
  startAnimation?: (toValue: number) => void
  areaCode?: string
  setAreaCode?: (areaCode: string) => void
  email?: string
  setEmail?: (email: string) => void
}

export default function WelcomeScreen() {
  const { t } = useI18n()
  const location = useLocation()
  const hash = location.hash.replace('#', '')

  const _section = 'register'
  // TODO: 缓存
  // const current = useCurrentAccount()

  const [section, _setSection] = useState<WELCOME_STEP_TYPES>(_section as WELCOME_STEP_TYPES)

  const setSection = (section: WELCOME_STEP_TYPES) => {
    replace(MOBILE_LOGIN_PAGE + '#' + section)
    _setSection(section)
  }

  const [isLoading, setIsLoading] = useState(false)

  // 获取国家列表
  const [countryList, setCountryList] = useState<Common.AreaCodeItem[]>([])

  const getCountryList = async () => {
    try {
      const res = await getAreaCode()
      const list = res.data?.filter((item) => item.areaCode !== '0')
      setCountryList(list || [])
    } catch (error) {
      console.error(error)
    }
  }

  useLayoutEffect(() => {
    getCountryList()
  }, [])

  const sectionRef = useRef<TypeSection | null>(null)
  const gobackHandler = (e: any) => {
    sectionRef.current?.goback()
    return true
  }

  useEffect(() => {
    window.addEventListener('popstate', gobackHandler)
    return () => window.removeEventListener('popstate', gobackHandler)
  }, [])

  // TODO: 版本更新的方法， 不允许打包进发布版本中

  //  背景动画
  // const [scrollY, setScrollY] = useState(new Value(0))

  // // 定义动画函数
  const startAnimation = (toValue: number) => {
    // timing(scrollY, {
    //   toValue, // 动画结束时的值
    //   duration: 180, // 动画持续时间，单位为毫秒
    //   easing: Easing.out(Easing.quad), // 先快后慢的缓动效果
    //   useNativeDriver: false // 如果动画作用于非样式属性，比如数值，useNativeDriver必须为false
    // }).start()
  }

  const [success, setSuccess] = useState(false)
  const sections: Record<WELCOME_STEP_TYPES, ReactElement> = {
    register: <Section ref={sectionRef} startAnimation={startAnimation} countryList={countryList} setSuccess={setSuccess} />
  }

  return (
    <AuthLayout back title={success ? t('a.mimaxiugaichenggong') : t('a.chongzhimima')} loading={isLoading}>
      {success ? (
        <>
          <p>{t('a.chengongxiugaimima')}</p>
          <Button type="primary" height={48} className="mt-4 w-full" onClick={() => push('/user/login')}>
            {t('a.qianwangdenglu')}
          </Button>
        </>
      ) : (
        sections[section]
      )}
    </AuthLayout>
  )
}
