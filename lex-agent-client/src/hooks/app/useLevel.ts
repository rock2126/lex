import { SOURCE_CURRENCY } from '@/constants'
import { stores } from '@/context/mobxProvider'
import { useI18n } from '@/pages/webapp/hooks/useI18n'
import { useEffect, useMemo, useState } from 'react'

export const useLevel = () => {
  const i18n = useI18n()

  const { agent } = stores
  const data = agent.agentCountData

  const [level, setLevel] = useState<string>('')

  const levels = useMemo(() => {
    return (
      data.agentLevelConfigVO?.levelConfigVOList?.map((item: Agent.LevelConfig, index: number) => ({
        label: item.levelName || '',
        // key: item.levelIndex || index + 1
        key: `${index + 1}`
      })) || []
    )
  }, [data])

  useEffect(() => {
    if (!levels.some((item) => item.key === level)) {
      setLevel(levels[0]?.key || '')
    }
  }, [level, levels])

  const zige = useMemo(() => {
    const item = data.agentLevelConfigVO?.levelConfigVOList?.find((item: Agent.LevelConfig, index: number) => `${index + 1}` === level)
    const requirement = (value?: number) => (value === null || value === undefined ? '—' : `≥${value}`)

    return [
      {
        label: `${i18n.t('a.jiaoyiliang')}(${i18n.t('mt.shou2')})`,
        key: '1',
        value: requirement(item?.tradeVolume)
      },
      {
        label: `${i18n.t('a.rujin')}(${SOURCE_CURRENCY})`,
        key: '2',
        value: requirement(item?.netDeposit)
      },
      {
        label: `${i18n.t('a.jiaoyirenshu')}(${i18n.t('a.ge')})`,
        key: '3',
        value: requirement(item?.userCount)
      },
      {
        label: `${i18n.t('a.jingzhi')}(${SOURCE_CURRENCY})`,
        key: '4',
        value: requirement(item?.netValue)
      }
    ]
  }, [data, level, i18n])

  const mode = [
    // {
    //   label: i18n.t('a.dengjimoshifanyong'),
    //   key: 'rebateConfigVOList'
    // }
    {
      label: i18n.t('a.duocengjimoshifanyong'),
      key: 'multiLevelConfigVOList'
    }
  ]

  const guize = useMemo(() => {
    return (
      data.agentLevelConfigVO?.levelConfigVOList?.find((item: Agent.LevelConfig, index: number) => `${index + 1}` === level)
        ?.rebateConfigVOList || []
    )
  }, [data, level])

  return { levels, zige, mode, level, setLevel, guize }
}
