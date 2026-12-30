import { forwardRef, useImperativeHandle, useRef } from 'react'

import Popup from '@/components/UI/Popup'
import { useI18n } from '@/pages/webapp/hooks/useI18n'
import { LngList } from '@/pages/webapp/pages/UserCenter/Language'

export type LanguagePopup = { show: () => void }

const PopupSelect = forwardRef<LanguagePopup>(function PopupSelect(_, ref) {
  const detailRef = useRef<{ show: () => void; close: () => void }>(null)
  const { t } = useI18n()
  useImperativeHandle(ref, () => ({ show: () => detailRef.current?.show() }))
  return (
    <Popup
      contentStyle={{ paddingBottom: 0, overflowY: 'auto', maxHeight: 'calc(86dvh - 56px)' }}
      height="min(370px, 86dvh)"
      ref={detailRef}
      title={t('app.pageTitle.Language')}
      destroyOnClose
    >
      <div className="px-[14px] pb-4">
        <LngList onSelect={() => detailRef.current?.close()} />
      </div>
    </Popup>
  )
})

export default PopupSelect
