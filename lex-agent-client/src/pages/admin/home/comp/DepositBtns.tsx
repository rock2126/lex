import { useEnv } from '@/context/envProvider'
import { useTheme } from '@/context/themeProvider'
import { ProCard } from '@ant-design/pro-components'
import { FormattedMessage, history } from '@umijs/max'

export default function DepositBtns() {
  const { isMobileOrIpad } = useEnv()
  const { theme } = useTheme()
  const height = isMobileOrIpad ? 42 : 60
  return (
    <ProCard ghost gutter={12} style={isMobileOrIpad ? { marginTop: 12 } : {}}>
      <ProCard style={{ height, minWidth: 0, marginLeft: -5 }} layout="center" bordered hoverable>
        <div
          className="flex min-w-0 items-center justify-center gap-1"
          onClick={() => {
            history.push('/fund/withdrawal')
          }}
        >
          <img src="/img/icons/qukuan@2x.png" className="h-[30px] w-[30px] shrink-0" />
          <span className="min-w-0 text-center text-main font-bold text-base">
            <FormattedMessage id="mt.tixian" />
          </span>
        </div>
      </ProCard>
      <ProCard style={{ background: theme.colors.backgroundColor.primary, height, minWidth: 0 }} layout="center" bordered hoverable>
        <div
          className="flex min-w-0 items-center justify-center gap-1"
          onClick={() => {
            history.push('/fund/deposit')
          }}
        >
          <img src="/img/icons/cunkuan.png" className="h-[30px] w-[30px] shrink-0" />
          <span className="min-w-0 text-center text-white font-bold text-base">
            <FormattedMessage id="a.rujin" />
          </span>
        </div>
      </ProCard>
    </ProCard>
  )
}
