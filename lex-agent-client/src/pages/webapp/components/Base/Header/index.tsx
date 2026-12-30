import { NavBar, NavBarProps } from 'antd-mobile'

import Iconfont from '@/components/Base/Iconfont'
import { useI18n } from '@/pages/webapp/hooks/useI18n'
import { useEnv } from '@/context/envProvider'
import { cn } from '@/utils/cn'
import { useEmotionCss } from '@ant-design/use-emotion-css'
import { history } from '@umijs/max'

type IProps = NavBarProps & {
  title?: React.ReactNode
  onBack?: () => void
  /**是否展示返回箭头 */
  back?: boolean
  left?: React.ReactNode
}

// 移动端公共导航组件
function Header({ title, onBack, back = true, left, ...res }: IProps) {
  const { t } = useI18n()
  const { isRNWebview } = useEnv()
  const className = useEmotionCss(({ token }) => {
    return {
      '&': {
        background: '#fff'
      },
      '.adm-nav-bar-title': {
        fontWeight: 600
      }
    }
  })

  if (isRNWebview) return <></>

  return (
    <NavBar
      back={null}
      left={
        <>
          {left ? (
            left
          ) : back ? (
            <button
              type="button"
              aria-label={t('common.back')}
              onClick={() => {
                if (onBack) {
                  onBack()
                } else {
                  history.back()
                }
              }}
            >
              <Iconfont name="fanhui" width={36} height={36} />
            </button>
          ) : null}
        </>
      }
      className={cn(className)}
      {...res}
    >
      {title}
    </NavBar>
  )
}

export default Header
