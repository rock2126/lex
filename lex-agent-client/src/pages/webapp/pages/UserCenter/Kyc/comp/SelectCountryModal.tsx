import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'

import Iconfont from '@/components/Base/Iconfont'
import { useTheme } from '@/context/themeProvider'
import Search from '@/pages/webapp/components/Base/Search'
import SheetModal, { SheetRef } from '@/pages/webapp/components/Base/SheetModal'
import { useI18n } from '@/pages/webapp/hooks/useI18n'
import { getAreaCode } from '@/services/api/common'
import { localizedCountry } from '@/utils/agentLocale'

type IProps = {
  onPress?: (item?: Common.AreaCodeItem) => void
  title?: string
}

export type ModalRef = {
  show: () => void
  close: () => void
}

export function CountryCodeButton({ areaCode, onClick }: { areaCode?: string; onClick: () => void }) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      className="agency-auth-country flex items-center gap-1 pl-[15px]"
      aria-label={t('common.qingxuanzequhao') + (areaCode ? ' +' + areaCode : '')}
      aria-haspopup="dialog"
      onClick={onClick}
    >
      {areaCode ? '+' + areaCode : t('components.select.PlacehodlerSim')}
      <Iconfont name="qiehuanzhanghu-xiala" size={24} />
    </button>
  )
}

const SelectCountryModal = forwardRef<ModalRef, IProps>(({ onPress, title }, ref) => {
  const { theme } = useTheme()
  const { t, locale } = useI18n()
  const [countries, setCountries] = useState<Common.AreaCodeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string>()
  const sheetRef = useRef<SheetRef>(null)

  useEffect(() => {
    getAreaCode()
      .then(({ data }) => setCountries(data?.filter((item) => item.areaCode !== '0') || []))
      .finally(() => setLoading(false))
  }, [])

  useImperativeHandle(ref, () => ({
    show: () => {
      setSearch('')
      sheetRef.current?.sheet.present()
    },
    close: () => sheetRef.current?.sheet.dismiss()
  }))

  const options = useMemo(() => countries.map((item) => ({ item, name: localizedCountry(item, locale) })), [countries, locale])
  const query = search.trim().toLowerCase()
  const matches = options.filter(({ item, name }) =>
    [name, item.abbr, item.nameCn, item.nameTw, item.nameEn, '+' + item.areaCode].some((value) => value?.toLowerCase().includes(query))
  )
  const heading = title || t('pages.login.Residence Country')

  return (
    <SheetModal
      ref={sheetRef}
      height="90%"
      hiddenFooter
      dragOnContent={false}
      aria-label={heading}
      header={
        <div className="mx-3 mb-3">
          <div className="mb-2 text-[22px] leading-7 font-medium">{heading}</div>
          <Search autoComplete="off" height={44} placeholder={t('common.operate.Search')} value={search} onChange={setSearch} />
        </div>
      }
    >
      <div className="flex flex-col gap-2 mx-3 pb-10">
        {loading ? t('common.Loading') : !matches.length && t('common.noData')}
        {matches.map(({ item, name }) => {
          const active = selectedId === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              className="flex items-center gap-2 rounded-lg border px-3 py-3 min-h-[60px] text-left text-base"
              style={{
                backgroundColor: theme.colors.backgroundColor.heavy,
                borderColor: active ? theme.colors.textColor.primary : theme.colors.borderColor.weak,
                color: theme.colors.textColor.primary
              }}
              onClick={() => {
                setSelectedId(item.id)
                onPress?.(item)
                sheetRef.current?.sheet.dismiss()
              }}
            >
              <span className="min-w-0 flex-1 break-words">{name}</span>
              <span>+{item.areaCode}</span>
              {active && <Iconfont name="danchuang-xuanzhong" size={26} />}
            </button>
          )
        })}
      </div>
    </SheetModal>
  )
})

export default SelectCountryModal
