import { forwardRef } from 'react'

import Trade from '@/components/Trade'

import StatisticCard from '../../../../../../../components/Trade/comp/StatisticCard'
import { useAccountLabels } from '../../../labels'

type IProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: any, allFields: any) => void
  onValuesChange?: (values: any) => void
  initialValues?: any
  active?: boolean
}

export default forwardRef(({ style, onFieldsChange, onValuesChange, initialValues, active }: IProps, ref) => {
  const text = useAccountLabels()
  if (!active) return null
  if (initialValues?.status !== 'ENABLE' || initialValues?.isTrade !== true) return <div>{text('readonly')}</div>
  return (
    <div>
      <div className="mb-3">
        <StatisticCard initialValues={initialValues} />
      </div>
      <Trade />
    </div>
  )
})
