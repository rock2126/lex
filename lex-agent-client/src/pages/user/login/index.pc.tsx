/* eslint-disable simple-import-sort/imports */
import {
  ArrowRightOutlined,
  BankOutlined,
  CustomerServiceOutlined,
  LockOutlined,
  MailOutlined,
  SwapOutlined,
  TeamOutlined
} from '@ant-design/icons'
import { LoginForm, ProFormText } from '@ant-design/pro-components'
import { FormattedMessage, useIntl, useModel } from '@umijs/max'
import { Form, Tooltip } from 'antd'
import { md5 } from 'js-md5'
import { observer } from 'mobx-react'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import PhoneSelectFormItem from '@/components/Admin/Form/PhoneSelectFormItem'
import Loading from '@/components/Base/Lottie/Loading'
import SwitchLanguage from '@/components/SwitchLanguage'
import { ADMIN_HOME_PAGE, DEFAULT_AREA_CODE, WEB_HOME_PAGE } from '@/constants'
import { useStores } from '@/context/mobxProvider'
import { useTheme } from '@/context/themeProvider'
import { getEnv } from '@/env'
import { login, registerSubmitEmail, registerSubmitPhone } from '@/services/api/user'
import { regEmail, regPassword } from '@/utils'
import { message } from '@/utils/message'
import { goKefu, push } from '@/utils/navigator'
import { setLocalUserInfo } from '@/utils/storage'

import RegisterValidateCode, { IValidateCodeType } from '../comp/RegisterValidateCode'
import styles from './login.module.less'

type ITabType = 'LOGIN' | 'REGISTER'

function SunIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4.6" />
      <path d="M12 1.8v2.4M12 19.8v2.4M4.79 4.79l1.7 1.7M17.51 17.51l1.7 1.7M1.8 12h2.4M19.8 12h2.4M4.79 19.21l1.7-1.7M17.51 6.49l1.7-1.7" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
    </svg>
  )
}

function getHeroCopy(locale: string) {
  if (locale.startsWith('vi')) {
    return {
      eyebrow: 'PARTNER PORTAL',
      title: 'Mạng lưới đại lý toàn cầu,',
      accent: 'hoa hồng minh bạch theo thời gian thực',
      description:
        'Quản lý khách hàng, theo dõi khối lượng giao dịch, thiết lập tỷ lệ hoàn phí và rút hoa hồng trong một không gian thống nhất.',
      badge: 'Cổng đối tác đại lý',
      footerItems: ['Quản lý khách hàng', 'Chi tiết hoa hồng', 'Rút hoa hồng'],
      hint: 'Dành riêng cho đối tác đại lý được ủy quyền'
    }
  }
  if (locale.startsWith('en')) {
    return {
      eyebrow: 'PARTNER PORTAL',
      title: 'Global partner network,',
      accent: 'transparent rebates in real time',
      description:
        'Manage invited clients, track trading volume, configure multi-tier rebate rules, and settle commissions from one unified workspace.',
      badge: 'Connected Agent Portal',
      footerItems: ['Client Network', 'Rebate Ledger', 'Commission Payouts'],
      hint: 'Authorized LEX partner access only'
    }
  }
  return {
    eyebrow: 'PARTNER PORTAL',
    title: '全球代理協作網絡，',
    accent: '返佣結算實時透明',
    description: '集中管理直屬客戶與下級團隊、靈活配置多層級返佣標準，隨時掌握業績走勢與佣金提現進度。',
    badge: '代理合作工作台',
    footerItems: ['客戶與團隊', '返佣明細', '佣金提現'],
    hint: '僅限已開通代理權限的合作夥伴登錄'
  }
}

function Content() {
  const intl = useIntl()
  const { global } = useStores()
  const { initialState, setInitialState } = useModel('@@initialState')
  const [tabActiveKey, setTabActiveKey] = useState<ITabType>('LOGIN')
  const [form] = Form.useForm()
  const ENV = getEnv()
  const brandName = global.env?.name || ENV.name || 'LEX'

  const [isEmailTab, setIsEmailTab] = useState(true)
  const [loading, setLoading] = useState(false)
  const [showValidateCodeInput, setShowValidateCodeInput] = useState(false)
  const [validateCodeType, setValidateCodeType] = useState<IValidateCodeType>('REGISTER')

  const isLoginTab = tabActiveKey === 'LOGIN'
  const registerWay = global.registerWay

  const username = Form.useWatch('username', form)
  const password = Form.useWatch('password', form)
  const phoneAreaCode = Form.useWatch('phoneAreaCode', form) || `+${DEFAULT_AREA_CODE}`

  const validateCodeRef = useRef<any>()
  const pwdTipsRef = useRef<any>()

  const { list } = useModel('areaList')
  const defaultAreaCode = list?.find((item) => item.areaCode === DEFAULT_AREA_CODE)

  useEffect(() => {
    setIsEmailTab(registerWay === 'EMAIL')
  }, [registerWay])

  const fetchUserInfo = async () => {
    const userInfo = await initialState?.fetchUserInfo?.()
    if (userInfo) {
      flushSync(() => {
        setInitialState((s) => ({
          ...s,
          currentUser: userInfo
        }))
      })
    }
    return userInfo
  }

  const handleSubmitLogin = async (values: User.LoginParams) => {
    try {
      setLoading(true)
      const result = await login({
        username: values.username?.trim(),
        password: md5(values.password?.trim() as string),
        phoneAreaCode,
        tenanId: '000000',
        type: 'account',
        grant_type: 'password',
        scope: 'all'
      })

      if (result?.success) {
        setLocalUserInfo(result as User.UserInfo)
        setTimeout(() => {
          setLoading(false)
          push(WEB_HOME_PAGE)
        }, 600)
        return
      } else {
        setLoading(false)
      }
    } catch (error: any) {
      message.info(error.message)
      setLoading(false)
    }
  }

  const handleSendValidateCode = async () => {
    setShowValidateCodeInput(true)
    setValidateCodeType('REGISTER')
    setTimeout(() => {
      validateCodeRef.current?.sendCode({
        emailOrPhone: username,
        phoneAreaCode
      })
    }, 300)
  }

  const handleSubmitRegister = async () => {
    setLoading(true)
    const formData = form.getFieldsValue()
    const validateCodeFormData = validateCodeRef.current?.form?.getFieldsValue?.() || {}
    const values = {
      ...formData,
      ...validateCodeFormData
    }
    const reqFn = isEmailTab ? registerSubmitEmail : registerSubmitPhone
    const params = {
      emailOrPhone: username,
      validateCode: values.validateCode,
      password: md5(values.password as string),
      country: values.country,
      code: ENV.REGISTER_APP_CODE,
      phoneAreaCode: values.phoneAreaCode
    } as User.RegisterParams

    if (!isEmailTab) {
      params.phoneAreaCode = phoneAreaCode
    }
    const res = await reqFn(params)
    setLoading(false)
    if (res.success) {
      validateCodeRef.current?.stopCountDown?.()
      setTabActiveKey('LOGIN')
      message.info(intl.formatMessage({ id: 'mt.zhucechenggong' }))

      const result = await login({
        username,
        password: md5(values.password as string),
        phoneAreaCode,
        tenanId: '000000',
        type: 'account',
        grant_type: 'password',
        scope: 'all'
      })

      if (result?.success) {
        setLocalUserInfo(result)
        const currentUser = await fetchUserInfo()
        // @ts-ignore
        const hasAccount = currentUser?.accountList?.filter((item) => !item.isSimulate)?.length > 0
        const jumpPath = hasAccount ? WEB_HOME_PAGE : ADMIN_HOME_PAGE
        push(jumpPath)
      }
    }
  }

  const hero = getHeroCopy(intl.locale)

  return (
    <>
      <div className={styles.form} style={{ display: showValidateCodeInput || validateCodeType === 'RESET_PWD' ? 'none' : 'block' }}>
        {!loading && (
          <>
            <div className={styles.intro}>
              <div className={styles.formEyebrow}>{brandName} AGENT</div>
              <h1>
                <FormattedMessage id="a.welcomeback" values={{ value: brandName }} />
              </h1>
              <p>
                <FormattedMessage id="a.logintotheenterprise" />
              </p>
            </div>
            <LoginForm
              layout="vertical"
              containerStyle={{ padding: 0 }}
              contentStyle={{ width: '100%', minWidth: 0 }}
              submitter={{
                searchConfig: {
                  submitText: isLoginTab ? (
                    intl.formatMessage({ id: 'mt.denglu' })
                  ) : (
                    <span>{intl.formatMessage({ id: 'mt.lijizhuce' })}</span>
                  )
                },
                submitButtonProps: {
                  block: true,
                  size: 'large',
                  className: styles.submitButton,
                  icon: <ArrowRightOutlined />,
                  iconPosition: 'end',
                  disabled: !username || !password
                }
              }}
              onFinish={async (values) => {
                if (isLoginTab) {
                  handleSubmitLogin(values as User.LoginParams)
                } else {
                  handleSendValidateCode()
                }
              }}
              form={form}
              initialValues={{
                phoneAreaCode: `+${DEFAULT_AREA_CODE}`,
                country: defaultAreaCode?.abbr || ''
              }}
            >
              {isEmailTab && (
                <ProFormText
                  name="username"
                  fieldProps={{
                    size: 'large',
                    prefix: <MailOutlined />,
                    autoComplete: 'username'
                  }}
                  placeholder={intl.formatMessage({ id: 'mt.shurudianziyouxiang' })}
                  required={false}
                  label={<FormattedMessage id="common.dianziyouxiang" />}
                  rules={[
                    {
                      required: true,
                      message: intl.formatMessage({ id: 'mt.youxianggeshibuzhengque' }),
                      pattern: regEmail
                    }
                  ]}
                />
              )}

              {!isEmailTab && (
                <PhoneSelectFormItem
                  names={['username', 'phoneAreaCode', 'country']}
                  form={form}
                  height={46}
                  label={<FormattedMessage id="common.shoujihaoma" />}
                />
              )}

              <ProFormText.Password
                name="password"
                required={false}
                label={intl.formatMessage({ id: 'common.mima' })}
                placeholder={intl.formatMessage({ id: 'mt.shurumima' })}
                fieldProps={{
                  size: 'large',
                  prefix: <LockOutlined />,
                  autoComplete: 'current-password',
                  onFocus: () => {
                    pwdTipsRef?.current?.show()
                  },
                  onBlur: () => {
                    pwdTipsRef?.current?.hide()
                  }
                }}
                rules={[
                  {
                    required: true,
                    message: isLoginTab
                      ? intl.formatMessage({ id: 'mt.qingshurumima' })
                      : intl.formatMessage({ id: 'mt.pleaseInputPwdPlaceholder' }),
                    pattern: isLoginTab ? undefined : regPassword
                  }
                ]}
              />

              {ENV.FORGOT_PASSWORD_MODULE && (
                <div className="text-[var(--color-text-weak)] text-sm cursor-pointer -mt-2 mb-5">
                  <FormattedMessage id="a.wangjimima" />
                  <span
                    className="text-[var(--color-brand-primary)] ml-1 font-medium"
                    onClick={() => {
                      push('/user/reset')
                    }}
                  >
                    <FormattedMessage id="a.zhaohuimima" />
                  </span>
                </div>
              )}
            </LoginForm>
            <p className={styles.accessHint}>
              <LockOutlined />
              {hero.hint}
            </p>
          </>
        )}

        {loading && (
          <div className={styles.loadingBox}>
            <Loading width={140} height={140} />
            <div className="flex flex-col items-center justify-center mt-5 px-6">
              <div className="text-base text-[var(--color-text-primary)] font-semibold">
                <FormattedMessage id="mt.dengluzhong" />
              </div>
            </div>
          </div>
        )}
      </div>

      <RegisterValidateCode
        sendType={isEmailTab ? 'EMIAL' : 'PHONE'}
        ref={validateCodeRef}
        onConfirm={handleSubmitRegister}
        onBack={() => {
          setValidateCodeType('REGISTER')
          setShowValidateCodeInput(false)
        }}
        type={validateCodeType}
        open={showValidateCodeInput}
      />
    </>
  )
}

function Login() {
  const intl = useIntl()
  const { global } = useStores()
  const { theme, toggleTheme } = useTheme()
  const ENV = getEnv()
  const brandName = global.env?.name || ENV.name || 'LEX'
  const isDark = theme.isDark
  const hero = getHeroCopy(intl.locale)

  return (
    <main className={styles.page} lang={intl.locale}>
      <div className={styles.shell}>
        <aside className={styles.brandPanel}>
          <div className={styles.brandHeader}>
            <img src="/platform/img/pc-logo-dark.svg" alt={brandName} />
            <span>AGENT</span>
          </div>
          <div className={styles.brandContent}>
            <div className={styles.eyebrow}>{hero.eyebrow}</div>
            <h2>
              {hero.title}
              <span>{hero.accent}</span>
            </h2>
            <p>{hero.description}</p>
            <div className={styles.workspaceArt} aria-hidden="true">
              <div className={styles.artHeader}>
                <span className={styles.artDots}>
                  <i />
                  <i />
                  <i />
                </span>
                <span>{brandName} AGENT WORKSPACE</span>
                <span className={styles.artDot} />
              </div>
              <div className={styles.artBody}>
                <div className={styles.artRail}>
                  <span className={styles.artRailActive}>
                    <TeamOutlined />
                  </span>
                  <span>
                    <SwapOutlined />
                  </span>
                  <span>
                    <BankOutlined />
                  </span>
                  <span className={styles.artRailLine} />
                  <span className={styles.artAvatar} />
                </div>
                <div className={styles.artCanvas}>
                  <div className={styles.artSummary}>
                    <span />
                    <span />
                  </div>
                  <div className={styles.artCards}>
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className={styles.artChart}>
                    <svg viewBox="0 0 300 96" fill="none" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id="agent-login-chart-fill" x1="0" y1="0" x2="0" y2="1">
                          <stop stopColor="#77aaff" stopOpacity=".24" />
                          <stop offset="1" stopColor="#77aaff" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M0 82 L34 68 L67 72 L100 46 L134 52 L167 28 L200 36 L233 18 L266 22 L300 6 V96 H0Z"
                        fill="url(#agent-login-chart-fill)"
                      />
                      <path
                        d="M0 82 L34 68 L67 72 L100 46 L134 52 L167 28 L200 36 L233 18 L266 22 L300 6"
                        stroke="#89b4ff"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <div className={styles.artRows}>
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
              <div className={styles.artBadge}>
                <TeamOutlined />
                {hero.badge}
              </div>
            </div>
          </div>
          <div className={styles.brandFooter}>
            <span>
              <TeamOutlined />
              {hero.footerItems[0]}
            </span>
            <span>
              <SwapOutlined />
              {hero.footerItems[1]}
            </span>
            <span>
              <BankOutlined />
              {hero.footerItems[2]}
            </span>
          </div>
        </aside>

        <section className={styles.panel}>
          <header className={styles.toolbar}>
            <img
              className={styles.compactLogo}
              src={isDark ? '/platform/img/pc-logo-dark.svg' : '/platform/img/pc-logo.svg'}
              alt={brandName}
            />
            <button
              type="button"
              className={styles.toolbarIconBtn}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </button>
            <SwitchLanguage isAdmin={false} />
            <Tooltip title={<FormattedMessage id="mt.zaixiankefu" />} placement="bottom">
              <button type="button" className={styles.toolbarIconBtn} onClick={goKefu} aria-label="Customer support">
                <CustomerServiceOutlined />
              </button>
            </Tooltip>
          </header>

          <Content />

          <footer className={styles.footer}>
            <FormattedMessage id="mt.fengxianjinggao" />
            <span> · </span>
            <FormattedMessage id="ui.risk" />
            <br />
            <span>
              {brandName} © {new Date().getFullYear()} <FormattedMessage id="ui.cookies" />
            </span>
          </footer>
        </section>
      </div>
    </main>
  )
}

export default observer(Login)
