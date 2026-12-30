import React, { useState, useEffect } from 'react'
import { SUPPORTED_LANGUAGES, type ILanguage } from '@/constants/enum'
import { useTheme } from '@/context/themeProvider'
import { useLang } from '@/context/languageProvider'
import { STORAGE_GET_TOKEN, STORAGE_GET_USER_INFO } from '@/utils/storage'
import { Overlay } from '../../../packages/im/Overlay'
import { Support } from '../../../packages/im/Support'
import { getEnv } from '@/env'

function account() {
  if (!STORAGE_GET_TOKEN()) return ''
  const user = STORAGE_GET_USER_INFO()
  return String(user?.tenant_id || '') + '/' + String(user?.user_id || '')
}

export function ChatWindow({ onClose, visible = true }: { onClose: () => void; visible?: boolean }) {
  const { lng, setLng } = useLang()
  const { theme, setMode } = useTheme()
  const display = { languages: SUPPORTED_LANGUAGES, setLanguage: (value: string) => setLng(value as ILanguage), mode: theme.mode, setMode }
  const [key, setKey] = useState(account)
  useEffect(() => {
    const update = () => setKey(account())
    const timer = setInterval(update, 500)
    window.addEventListener('storage', update)
    const logout = () => {
      setKey('')
      if (visible) onClose()
    }
    window.addEventListener('im.logout', logout)
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', update)
      window.removeEventListener('im.logout', logout)
    }
  }, [onClose, visible])
  return (
    <Support
      key={key}
      brand={getEnv().name || 'LEX'}
      visible={visible}
      locale={lng}
      display={display}
      scope={key ? 'user' : 'guest'}
      onClose={onClose}
    />
  )
}

export function SupportOverlay() {
  const locale = useLang().lng
  return <Overlay locale={locale} render={(visible, close) => <ChatWindow visible={visible} onClose={close} />} />
}
