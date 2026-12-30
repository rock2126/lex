import Button from '@/components/Base/Button'
import Dropdown from '@/components/Base/Dropdown'
import Iconfont from '@/components/Base/Iconfont'
import { DEFAULT_CURRENCY_DECIMAL, SOURCE_CURRENCY } from '@/constants'
import { useEnv } from '@/context/envProvider'
import { stores } from '@/context/mobxProvider'
import { useI18n } from '@/pages/webapp/hooks/useI18n'
import { submitWithdrawal } from '@/services/api/agent'
import { formatNum } from '@/utils'
import { message } from '@/utils/message'
import { FormattedMessage } from '@umijs/max'
import { observer } from 'mobx-react'
import { Key, useEffect, useLayoutEffect } from 'react'
import './index.less'

function Balance({ style }: { style?: React.CSSProperties }) {
  const i18n = useI18n()
  const { agent } = stores
  const accountList = agent.accountList

  const settingsInfo = agent.settingsInfo

  useEffect(() => {
    stores.agent.fetchSettingsInfo()
  }, [])

  useLayoutEffect(() => {
    stores.agent.fetchUserInfo()
  }, [])

  const { isMobileOrIpad } = useEnv()
  const currentAccountInfo = agent.currentAccountInfo

  const onWithdraw = () => {
    if (!agent.currentAccountInfo) {
      message.info(i18n.t('a.qingxuanzetixianzhanghu'))
      return
    }

    if (Number(agent?.info?.money) <= 0) {
      message.info(i18n.t('a.zanwuyue'))
      return
    }

    if (settingsInfo?.minWithdrawAmount && Number(agent?.info?.money) < settingsInfo.minWithdrawAmount) {
      message.info(
        i18n.t('a.diyuzuiditixianjine', { value: formatNum(settingsInfo.minWithdrawAmount, { precision: DEFAULT_CURRENCY_DECIMAL }) })
      )
      return
    }

    submitWithdrawal({
      tradeAccountId: agent.currentAccountInfo.tradeAccountId
    }).then((res) => {
      if (res.success) {
        message.info(i18n.t('mt.caozuochenggong'))
        stores.agent.fetchUserInfo()
      }
    })
  }

  const disabled = !(Number(agent.info?.money) > 0)
  return (
    <section className="agent-wallet-surface" style={style}>
      <div>
        <div className="agent-wallet-caption">
          <FormattedMessage id="a.qianbaoyue" /> ({SOURCE_CURRENCY})
        </div>
        <strong className="agent-wallet-total">{formatNum(agent.info?.money)}</strong>
      </div>
      <div className="agent-wallet-destination">
        <span>
          <FormattedMessage id="a.tixianjiaoyizhanghu" />
        </span>
        <Dropdown
          menu={{
            onClick: ({ key }) => {
              const selected = accountList.find((v) => String(v.tradeAccountId) === key)
              if (selected) agent.setCurrentAccountInfo(selected)
            },
            items: accountList.map((v) => ({
              type: 'item',
              label: [v.name, '#' + v.tradeAccountId].filter(Boolean).join(' '),
              key: v.tradeAccountId as Key
            }))
          }}
        >
          <button type="button" disabled={!accountList.length}>
            {currentAccountInfo?.tradeAccountId
              ? [currentAccountInfo.name, '#' + currentAccountInfo.tradeAccountId].filter(Boolean).join(' ')
              : i18n.t('a.qingxuanzetixianzhanghu')}
            <Iconfont name="xiala1" width={17} height={17} color="currentColor" />
          </button>
        </Dropdown>
      </div>
      <Button
        className="agent-wallet-action"
        type="primary"
        height={isMobileOrIpad ? 44 : 46}
        size={isMobileOrIpad ? 'large' : 'middle'}
        disabled={disabled}
        onClick={onWithdraw}
      >
        <FormattedMessage id="a.quanutiquan" />
      </Button>
    </section>
  )
}
export default observer(Balance)
