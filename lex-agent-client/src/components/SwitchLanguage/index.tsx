import { DownOutlined, GlobalOutlined } from '@ant-design/icons'
import { getAllLocales } from '@umijs/max'
import { Button, Dropdown } from 'antd'
import { useRef } from 'react'

import { LanguageMap } from '@/constants/enum'
import { useEnv } from '@/context/envProvider'
import { useLang } from '@/context/languageProvider'

import { HeaderTheme } from '../Admin/Header/types'
import PopupSelect from './PopupSelect'

type IProps = {
  /**管理端 */
  isAdmin?: boolean
  /**交易页面 */
  isTrade?: boolean
  /**主题 */
  theme?: HeaderTheme
}

export default function SwitchLanguage({ isAdmin = true }: IProps) {
  const { lng, setLng } = useLang()
  const { isMobileOrIpad } = useEnv()
  const languages = getAllLocales()

  const langMenu = {
    selectedKeys: [lng],
    onClick: async ({ key }: any) => {
      setLng(key)
    },
    items: languages.map((key: any) => {
      const localeObj = LanguageMap[key]
      return {
        key,
        style: { minWidth: '148px', color: 'var(--color-text-primary)' },
        label: (
          <div className="flex flex-row items-center justify-start gap-2 text-left whitespace-nowrap">
            <span role="img" className="inline-flex items-center justify-center w-5 shrink-0 leading-none">
              {localeObj?.icon || '🌐'}
            </span>
            <span>{localeObj?.label || 'en-US'}</span>
          </div>
        )
      }
    })
  }
  const popupSelectRef = useRef<any>(null)

  if (isMobileOrIpad) {
    return (
      <>
        <Button
          type="text"
          shape="circle"
          className={isAdmin ? 'agent-header-icon-btn' : 'agent-toolbar-btn'}
          icon={<GlobalOutlined />}
          onClick={() => popupSelectRef.current?.show()}
        />
        <PopupSelect ref={popupSelectRef} />
      </>
    )
  }

  return (
    <Dropdown menu={langMenu} placement="bottomRight">
      {isAdmin ? (
        <Button type="text" shape="circle" className="agent-header-icon-btn" icon={<GlobalOutlined />} />
      ) : (
        <button type="button" className="agent-language-trigger">
          <GlobalOutlined />
          <span>{LanguageMap[lng]?.label || lng}</span>
          <DownOutlined />
        </button>
      )}
    </Dropdown>
  )
}
