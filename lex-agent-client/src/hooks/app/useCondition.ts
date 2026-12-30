import Big from 'big.js'

import { SOURCE_CURRENCY } from '@/constants'
import { stores } from '@/context/mobxProvider'
import { useI18n } from '@/pages/webapp/hooks/useI18n'

export const useCondition = () => {
  const i18n = useI18n()

  const progress = stores.agent.agentCountData.levelConfigCountVO
  function metric(value: number | undefined, max: number | undefined, unit: string, label: string) {
    const done = value !== undefined && value !== null && max !== undefined && max !== null && new Big(value).gte(max)
    return { value, max, unit, label, done }
  }
  const conditions = [
    metric(progress?.achievedTradeVolume, progress?.tradeVolume, i18n.t('mt.shou2'), i18n.t('a.jiaoyiliang')),
    metric(progress?.achievedUserCount, progress?.userCount, i18n.t('a.ge'), i18n.t('a.jiaoyirenshu')),
    metric(progress?.achievedNetDeposit, progress?.netDeposit, SOURCE_CURRENCY, i18n.t('a.jinrujin')),
    metric(progress?.achievedNetValue, progress?.netValue, SOURCE_CURRENCY, i18n.t('a.jingzhi'))
  ]
  return { conditions }
}
