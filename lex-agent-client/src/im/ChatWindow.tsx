import React, { useState, useEffect } from 'react'
import { SUPPORTED_LANGUAGES, type ILanguage } from '@/constants/enum'
import { useTheme } from '@/context/themeProvider'
import { useLang } from '@/context/languageProvider'
import { STORAGE_GET_TOKEN, STORAGE_GET_USER_INFO } from '@/utils/storage'
import ReconnectingWebSocket from 'reconnecting-websocket'
import { getEnv } from '@/env'
import { Overlay } from '../../../packages/im/Overlay'
import { Support } from '../../../packages/im/Support'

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
  useEffect(() => {
    const url = getEnv().ws,
      token = STORAGE_GET_TOKEN()
    if (!visible || !key || !url || !token) return
    const socket = new ReconnectingWebSocket(url, ['WebSocket', token], { maxEnqueuedMessages: 0 })
    const update = () => {
      window.dispatchEvent(new Event('im.updated'))
    }
    socket.addEventListener('open', update)
    socket.addEventListener('message', (event) => {
      try {
        const frame = JSON.parse(event.data)
        if (frame.header?.msgId === 'p2p' && frame.body?.extData?.event === 'im.updated') update()
      } catch {
        /* Unrelated WebSocket frames can be ignored. */
      }
    })
    const heartbeat = setInterval(() => {
      if (socket.readyState !== WebSocket.OPEN) return
      const info = STORAGE_GET_USER_INFO()
      socket.send(
        JSON.stringify({
          header: { tenantId: info?.tenant_id, userId: info?.user_id, msgId: 'heartbeat', flowId: String(Date.now()) },
          body: {}
        })
      )
    }, 20000)
    return () => {
      clearInterval(heartbeat)
      socket.close()
    }
  }, [key, visible])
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
