import { ReloadOutlined } from '@ant-design/icons'
import { useRequest } from 'ahooks'
import { Button, message, Modal, Spin, Tag } from 'antd'
import React, { useState } from 'react'

import { accessDenied, type Session } from '../../../../../../packages/im/client'
import { LoadError, polling, timestamp } from './common'
import { useDeskText } from './language'
import { type Deposit, getContext } from './service'

type Props = { locale: string; session: Session; canReply: boolean; insert: (text: string) => boolean; revoked: () => void }

export default function Customer({ locale, session, canReply, insert, revoked }: Props) {
  const tr = useDeskText()

  const [selected, select] = useState<string>()
  const ctx = useRequest(() => getContext(session.id), {
    ...polling,
    pollingInterval: 30000,
    refreshDeps: [session.seq, session.version],
    onError(e) {
      select(undefined)
      if (accessDenied(e)) revoked()
    }
  })
  const status = (value: string) => ({ '1': tr('paymentPending'), '2': tr('paid'), '3': tr('paymentFailed') }[value] || tr('unknownStatus'))
  if (ctx.error) return <LoadError retry={ctx.refresh} />
  if (!ctx.data) return <Spin />
  const { country, email, phone, kyc, accounts, origin } = ctx.data
  const orders = new Map(ctx.data.orders.map((item) => [item.id, item]))
  const order = selected ? orders.get(selected) : undefined
  function quote(item: Deposit) {
    const text = tr('orderQuote', { number: item.orderNo, amount: item.amount, currency: item.currency, status: status(item.status) })
    if (insert(text)) select(undefined)
    else message.warning(tr('insertFailed'))
  }
  return (
    <>
      <details open className="desk-section">
        <summary>{tr('customerProfile')}</summary>
        {country && (
          <div className="desk-field">
            {tr('region')}
            <b>{country}</b>
          </div>
        )}
        <div className="desk-field">
          {tr('language')}
          <b>{session.language}</b>
        </div>
        {email && (
          <div className="desk-field">
            {tr('email')}
            <b>{email}</b>
          </div>
        )}
        {phone && (
          <div className="desk-field">
            {tr('phone')}
            <b>{phone}</b>
          </div>
        )}
        {kyc && (
          <div className="desk-field">
            KYC
            <Tag color={kyc === 'verified' ? 'green' : 'orange'}>{kyc === 'verified' ? tr('verified') : tr('unverified')}</Tag>
          </div>
        )}
        {!!accounts.length && (
          <div className="desk-field">
            {tr('accounts')}
            <b>{accounts.join(' · ')}</b>
          </div>
        )}
      </details>
      {origin?.seenAt && (
        <details open className="desk-section desk-origin">
          <summary>{tr('visitDetails')}</summary>
          {[
            ['IP', origin.ip],
            [tr('ipRegion'), origin.region],
            [tr('device'), [origin.device, origin.os, origin.browser].filter(Boolean).join(' · ')],
            [tr('browserLanguage'), origin.language],
            [tr('timeZone'), origin.zone],
            [tr('screen'), origin.screen],
            [tr('deviceId'), origin.identifier],
            [tr('fingerprint'), origin.fingerprint],
            [tr('deviceSessions'), origin.identifier ? String(origin.visits) : ''],
            [tr('lastVisit'), timestamp(origin.seenAt, locale)]
          ].map(([key, value]) =>
            value ? (
              <div key={key} className="desk-field">
                {key}
                <b>{value}</b>
              </div>
            ) : null
          )}
          <small>{tr('visitCaution')}</small>
        </details>
      )}
      <details open className="desk-section">
        <summary>{tr('linkedOrders')}</summary>
        {!orders.size && <small>{tr('noOrders')}</small>}
        {Array.from(orders.values()).map((o) => (
          <button
            type="button"
            key={o.id}
            className="desk-order"
            onClick={() => {
              select(o.id)
              ctx.refresh()
            }}
          >
            <span>
              <b>
                {o.amount} {o.currency}
              </b>
              <small>{o.orderNo}</small>
            </span>
            <Tag>{status(o.status)}</Tag>
          </button>
        ))}
        <Button icon={<ReloadOutlined />} type="text" size="small" loading={ctx.loading} onClick={ctx.refresh}>
          {tr('refresh')}
        </Button>
      </details>
      {order && (
        <Modal
          title={tr('depositDetails')}
          open
          onCancel={() => select(undefined)}
          footer={
            canReply ? (
              <Button type="primary" disabled={ctx.loading} onClick={() => quote(order)}>
                {tr('quoteOrder')}
              </Button>
            ) : null
          }
        >
          <p>
            {tr('orderNo')} · {order.orderNo}
          </p>
          <p>
            {order.amount} {order.currency}
          </p>
          <p>{status(order.status)}</p>
          <p>{timestamp(order.createdAt, locale)}</p>
        </Modal>
      )}
    </>
  )
}
