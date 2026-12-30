/* eslint-disable simple-import-sort/imports */
import { CustomerServiceOutlined, QuestionCircleOutlined } from '@ant-design/icons'
import { FormattedMessage, SelectLang as UmiSelectLang, useIntl } from '@umijs/max'
import { Button, Tooltip } from 'antd'
import { observer } from 'mobx-react'

import SwitchLanguage from '@/components/SwitchLanguage'
import { useEnv } from '@/context/envProvider'
import { useTheme } from '@/context/themeProvider'
import { goKefu } from '@/utils/navigator'

import { HeaderTheme } from '../Header/types'
import AccountDropdown from './AccountDropdown'

export type SiderTheme = 'light' | 'dark'

function SunIcon() {
  return (
    <svg
      width="17"
      height="17"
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
      width="17"
      height="17"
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

export const SelectLang = () => {
  return (
    <UmiSelectLang
      style={{
        padding: 4
      }}
      reload={false}
    />
  )
}

export const Question = () => {
  return (
    <div
      style={{
        display: 'flex',
        height: 26
      }}
      onClick={() => {
        window.open('https://pro.ant.design/docs/getting-started')
      }}
    >
      <QuestionCircleOutlined />
    </div>
  )
}

export const Concat = () => {
  const intl = useIntl()
  const { isMobileOrIpad } = useEnv()
  const concatDom = (
    <div
      style={{
        display: 'flex',
        border: isMobileOrIpad ? 'none' : '1px solid #eee',
        marginLeft: isMobileOrIpad ? 20 : 10
      }}
      onClick={() => {
        goKefu()
      }}
    >
      <img alt={intl.formatMessage({ id: 'common.kefu' })} src="/img/icons/message2.png" className="w-[20px] h-[20px]" />
    </div>
  )
  if (isMobileOrIpad) {
    return concatDom
  }
  return (
    <Tooltip placement="bottomRight" title={<FormattedMessage id="common.kefu" />}>
      {concatDom}
    </Tooltip>
  )
}

type IHeaderRightProps = {
  /**管理端 */
  isAdmin?: boolean
  /**是否是交易页面 */
  isTrade?: boolean
  /**主题 */
  theme?: HeaderTheme
}
export const HeaderRightContent = observer(({ isAdmin = true, isTrade, theme = 'black' }: IHeaderRightProps) => {
  const { theme: appTheme, toggleTheme } = useTheme()
  const intl = useIntl()
  const isDark = appTheme.isDark
  const themeTooltip = intl.formatMessage({ id: isDark ? 'agency.switchToLight' : 'agency.switchToDark' })

  return (
    <div className="agent-header-actions">
      <Tooltip title={themeTooltip} placement="bottom">
        <Button
          type="text"
          shape="circle"
          className="agent-header-icon-btn agent-theme-toggle"
          icon={isDark ? <SunIcon /> : <MoonIcon />}
          aria-label={themeTooltip}
          onClick={toggleTheme}
        />
      </Tooltip>
      <SwitchLanguage isAdmin={isAdmin} theme={theme} isTrade={isTrade} />
      <Tooltip title={<FormattedMessage id="mt.zaixiankefu" />} placement="bottom">
        <Button
          type="text"
          shape="circle"
          className="agent-header-icon-btn"
          icon={<CustomerServiceOutlined />}
          aria-label={intl.formatMessage({ id: 'mt.zaixiankefu' })}
          onClick={goKefu}
        />
      </Tooltip>
      <AccountDropdown theme={theme} />
    </div>
  )
})
