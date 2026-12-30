import { ArrowLeftOutlined, DesktopOutlined, MobileOutlined, ReloadOutlined } from '@ant-design/icons'
import { Button, Modal, Popconfirm, Segmented } from 'antd'
import React, { useState } from 'react'

import { type ILanguage, SUPPORTED_LANGUAGES } from '@/constants/enum'
import { useLang } from '@/context/languageProvider'
import { useTheme } from '@/context/themeProvider'

import { guestKey, type Session } from '../../../../../../packages/im/client'
import { Support } from '../../../../../../packages/im/Support'
import { useDeskText } from './language'

type Props = { locale: string; brand: string; onClose: (session?: Session) => void }

export default function CustomerView({ locale, brand, onClose }: Props) {
  const tr = useDeskText()

  const { setLng } = useLang()
  const { theme, setTheme } = useTheme()
  const display = {
    languages: SUPPORTED_LANGUAGES,
    setLanguage: (value: string) => setLng(value as ILanguage),
    mode: theme,
    setMode: setTheme
  }
  const [device, setDevice] = useState('app')
  const [instance, setInstance] = useState(0)
  const [active, setActive] = useState<Session>()
  function resetPreview() {
    sessionStorage.removeItem(guestKey)
    setActive(undefined)
    setInstance((n) => n + 1)
  }
  return (
    <Modal
      open
      centered
      footer={null}
      className={'desk-customer-view desk-customer-' + device}
      width={device === 'app' ? 414 : 484}
      onCancel={() => onClose()}
      title={tr('customerView')}
    >
      <div className="desk-customer-tools">
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => onClose(active)}>
          {tr('desk')}
        </Button>
        <Segmented
          value={device}
          onChange={setDevice}
          options={[
            { label: 'App', value: 'app', icon: <MobileOutlined /> },
            { label: tr('web'), value: 'web', icon: <DesktopOutlined /> }
          ]}
        />
        <Popconfirm title={tr('confirmNewVisitor')} onConfirm={resetPreview} okText={tr('confirm')} cancelText={tr('cancel')}>
          <Button type="text" title={tr('resetVisitor')} aria-label={tr('resetVisitor')} icon={<ReloadOutlined />} />
        </Popconfirm>
      </div>
      <div className="desk-preview-info">{tr('visitorNotice')}</div>
      <div className="desk-customer-frame">
        <Support
          display={display}
          key={instance}
          scope="guest"
          locale={locale}
          brand={brand}
          onSession={setActive}
          onClose={() => onClose()}
        />
      </div>
    </Modal>
  )
}
