import type { ReactElement } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { DEFAULT_AREA_CODE, MOBILE_LOGIN_PAGE } from '@/constants'
import { getEnv } from '@/env'
import { getAreaCode } from '@/services/api/common'
import { replace } from '@/utils/navigator'
import { useLocation } from '@umijs/max'
import { useI18n } from '../../hooks/useI18n'
import AuthLayout from '../../layouts/AuthLayout'
import { FooterForgotPassword, ForgotPasswordSection } from './ForgotPasswordSection'
import { ForgotVerifySection } from './ForgotVerifySection'
import { LoginSection } from './LoginSection'
import RegisterSection from './RegisterSection'
import { FooterResetPassword, ResetPasswordSection } from './ResetPasswordSection'
import { VerifySection } from './VerifySection'

export const FOOTER_BOTTOM = 100

export type WELCOME_STEP_TYPES =
  // | 'server'
  | 'login'
  | 'register'
  | 'verify'
  | 'forgotPassword' // 忘記密碼
  | 'forgotVerify' // 忘記密碼驗證
  | 'resetPassword' // 重置密碼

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

  const _section = ['login', 'register', 'verify', 'forgotPassword', 'forgotVerify', 'resetPassword'].includes(hash) ? hash : 'login'

  // TODO: 缓存
  // const current = useCurrentAccount()

  const [section, _setSection] = useState<WELCOME_STEP_TYPES>(_section as WELCOME_STEP_TYPES)

  const setSection = (section: WELCOME_STEP_TYPES) => {
    replace(MOBILE_LOGIN_PAGE + '#' + section)
    _setSection(section)
  }

  const [isLoading, setIsLoading] = useState(false)

  const [tenanId, setTenanId] = useState<string>()
  const [tenanName, setTenanName] = useState<string>('')
  const [email, setEmail] = useState<string>()
  const [phone, setPhone] = useState<string>()
  const [areaCode, setAreaCode] = useState<string>(DEFAULT_AREA_CODE)
  const [password, setPassword] = useState<string>()
  const [validateCode, setValidateCode] = useState<string>()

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

  // const coverMov = scrollY.interpolate({
  //   inputRange: [0, 100],
  //   outputRange: [0, -100]
  // })

  // const opacity = scrollY.interpolate({
  //   inputRange: [0, 10, 100],
  //   outputRange: [1, 1, 0]
  // })

  // const opacityReverse = scrollY.interpolate({
  //   inputRange: [0, 10, 100],
  //   outputRange: [0, 1, 1]
  // })

  const handleSubmit = () => {
    sectionRef.current?.submit?.()
  }

  const [disabled, setDisabled] = useState(false)

  const footers = {
    // login: getEnv().REGISTER_MODULE && <Footer setSection={setSection} />,
    forgotPassword: <FooterForgotPassword handleSubmit={handleSubmit} disabled={disabled} />,
    resetPassword: <FooterResetPassword handleSubmit={handleSubmit} disabled={disabled} />
  }

  const sections: Record<WELCOME_STEP_TYPES, ReactElement> = {
    login: (
      <LoginSection
        ref={sectionRef}
        tenanId={tenanId}
        setTenanId={setTenanId}
        tenanName={tenanName}
        setTenanName={setTenanName}
        setSection={setSection}
        startAnimation={startAnimation}
        email={email}
        setEmail={setEmail}
        phone={phone}
        setPhone={setPhone}
        areaCode={areaCode}
        setAreaCode={setAreaCode}
      />
    ),
    // server: (
    //   <ServerSection
    //     tenanId={tenanId}
    //     setTenanId={setTenanId}
    //     tenanName={tenanName}
    //     setTenanName={setTenanName}
    //     setSection={setSection}
    //     startAnimation={startAnimation}
    //   />
    // ),
    register: (
      <RegisterSection
        ref={sectionRef}
        setSection={setSection}
        startAnimation={startAnimation}
        email={email}
        setEmail={setEmail}
        phone={phone}
        setPhone={setPhone}
        areaCode={areaCode}
        setAreaCode={setAreaCode}
        setPassword={setPassword}
        countryList={countryList}
      />
    ),
    verify: (
      <VerifySection
        ref={sectionRef}
        setSection={setSection}
        startAnimation={startAnimation}
        email={email}
        phone={phone}
        password={password}
        countryList={countryList}
        areaCode={areaCode}
      />
    ),
    forgotPassword: (
      <ForgotPasswordSection
        ref={sectionRef}
        setSection={setSection}
        startAnimation={startAnimation}
        email={email}
        setEmail={setEmail}
        phone={phone}
        setPhone={setPhone}
        areaCode={areaCode}
        setAreaCode={setAreaCode}
        setDisabled={setDisabled}
      />
    ),
    forgotVerify: (
      <ForgotVerifySection
        ref={sectionRef}
        setSection={setSection}
        startAnimation={startAnimation}
        email={email}
        phone={phone}
        setValidateCode={setValidateCode}
        areaCode={areaCode}
      />
    ),
    resetPassword: (
      <ResetPasswordSection
        ref={sectionRef}
        setSection={setSection}
        startAnimation={startAnimation}
        email={email}
        phone={phone}
        areaCode={areaCode}
        validateCode={validateCode}
        setDisabled={setDisabled}
      />
    )
  }

  const titles: Record<WELCOME_STEP_TYPES, string> = {
    login: t('a.huanyinlaidao', { value: getEnv().name || 'LEX' }),
    register: t('pages.login.Register new account'),
    verify: t('pages.login.Verification Code'),
    forgotPassword: t('pages.login.Reset password'),
    forgotVerify: t('pages.login.Verification Code'),
    resetPassword: t('pages.login.Reset password')
  }
  return (
    <AuthLayout
      title={titles[section]}
      description={section === 'login' ? t('a.logintotheenterprise') : undefined}
      back={section !== 'login' && section !== 'verify' && (() => gobackHandler(null))}
      loading={isLoading}
    >
      {sections[section]}
      {section in footers && footers[section as keyof typeof footers]}
    </AuthLayout>
  )
}
