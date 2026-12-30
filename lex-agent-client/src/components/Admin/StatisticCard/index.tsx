import './index.less'
import { ProCardProps } from '@ant-design/pro-card/es/ProCard'
import { ProCard } from '@ant-design/pro-components'
import { isValidElement } from 'react'

import { DEFAULT_CURRENCY_DECIMAL } from '@/constants'
import { useEnv } from '@/context/envProvider'
import { useLang } from '@/context/languageProvider'
import { colorTextPrimary } from '@/theme/theme.config'
import { formatNum } from '@/utils'

type Item = {
  value?: string | number | React.ReactNode
  label?: string | React.ReactNode
  icon?: string | React.ReactNode
  valueColor?: string
  iconWidth?: number
  iconHeight?: number
  noFormatValue?: boolean
  renderItem?: (item: Item) => React.ReactNode
}
interface IProps {
  showCardBg?: boolean
  style?: React.CSSProperties
  /**@name 子卡片高度 */
  height?: number | string
  items: Item[]
  direction?: 'column' | 'row' | undefined
  /**@name 外层卡片属性 */
  cardProps?: ProCardProps
  /**@name 子卡片属性 */
  subCardProps?: ProCardProps
  /**@name label样式 */
  valueLabelStyle?: React.CSSProperties
  /**@name 是否需要格式化value值为统一小数点 */
  needFormatValue?: boolean
}
export default function StatisticCard({
  showCardBg,
  style = {},
  cardProps,
  subCardProps = {},
  valueLabelStyle,
  height = 60,
  items = [],
  needFormatValue = false
}: IProps) {
  const { isMobile } = useEnv()
  const { lng } = useLang()
  const proCardStyle = {} as React.CSSProperties
  if (showCardBg) {
    proCardStyle.background = 'var(--card-gradient-header-bg)'
  }
  const labelFontSize = isMobile ? 12 : 14
  const valueFontSize = isMobile ? 18 : 20
  const lineHeight = lng.startsWith('zh') ? '20px' : '15px'
  const renderItem = (item: Item) => {
    return (
      <>
        <span
          className="font-bold text-lg"
          style={{
            color: Number(item?.value) ? item?.valueColor || 'var(--color-text-primary)' : 'var(--color-text-primary)',
            fontSize: valueFontSize,
            lineHeight
          }}
        >
          {needFormatValue && !item?.noFormatValue ? formatNum(item?.value, { precision: DEFAULT_CURRENCY_DECIMAL }) : item?.value || 0}
        </span>
        <span className="text-[var(--color-text-secondary)]" style={{ fontSize: labelFontSize, lineHeight, ...valueLabelStyle }}>
          {item?.label}
        </span>
      </>
    )
  }
  const renderProCardItem = (item: Item) => {
    return (
      <div className="flex flex-col md:flex-row items-center text-center gap-0 md:gap-2" style={{ flexDirection: subCardProps.direction }}>
        {!isMobile && item?.icon ? (
          <>
            <>
              {isValidElement(item.icon) ? (
                item.icon
              ) : (
                <img src={item.icon as string} style={{ width: item.iconWidth || 46, height: item.iconHeight || 46 }} />
              )}
            </>
            <div className="flex flex-col items-start text-start">{renderItem(item)}</div>
          </>
        ) : (
          renderItem(item)
        )}
      </div>
    )
  }
  return (
    // @ts-ignore
    <ProCard ghost bordered style={{ ...style, ...proCardStyle }} bodyStyle={{ overflowX: 'auto', overflowY: 'hidden' }} {...cardProps}>
      {items.map((item: Item, index) => {
        return (
          // @ts-ignore
          <ProCard
            direction={item?.icon ? 'row' : 'column'}
            className={index !== items.length - 1 && items.length > 1 && !isMobile ? 'proCardDivider' : ''}
            key={index}
            style={{ background: 'transparent', minHeight: height }}
            layout="center"
            {...subCardProps}
          >
            {item?.renderItem ? (item as any).renderItem?.(item) : renderProCardItem(item)}
          </ProCard>
        )
      })}
    </ProCard>
  )
}

export function MobileMetrics({ items }: Pick<IProps, 'items'>) {
  return (
    <dl className="agent-mobile-metrics">
      {items.map(({ label, value }, index) => (
        <div key={index}>
          <dt>{label}</dt>
          <dd>{value ?? '–'}</dd>
        </div>
      ))}
    </dl>
  )
}
