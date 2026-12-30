import { SearchOutlined } from '@ant-design/icons'
import { useDebounce, useRequest } from 'ahooks'
import { Button, Empty, Input, Spin } from 'antd'
import React, { useState } from 'react'

import { accessDenied } from '../../../../../../packages/im/client'
import { labels, statusLabel } from '../../../../../../packages/im/copy'
import { bareId, Face, LoadError, polling, timestamp } from './common'
import { useDeskText } from './language'
import { loadContacts } from './service'

type Props = { locale: string; inspect: (id: string) => void; verify: () => void; revision: number }

export default function Contacts({ locale, inspect, verify, revision }: Props) {
  const tr = useDeskText()

  const t = labels(locale)
  const [value, search] = useState('')
  const keyword = useDebounce(value.trim(), { wait: 300 })
  const [pages, setPages] = useState(1)
  const contacts = useRequest(() => loadContacts(keyword, pages), {
    ...polling,
    refreshDeps: [keyword, pages, revision],
    onError(e) {
      if (accessDenied(e)) verify()
    }
  })
  return (
    <section className="desk-page">
      <header className="desk-heading">
        <h2>{tr('contacts')}</h2>
      </header>
      <div className="desk-card">
        <div className="desk-filters">
          <Input
            prefix={<SearchOutlined />}
            allowClear
            maxLength={128}
            value={value}
            placeholder={tr('searchContact')}
            onChange={(e) => {
              search(e.target.value)
              setPages(1)
            }}
          />
        </div>
        {contacts.error ? (
          <LoadError retry={contacts.refresh} />
        ) : !contacts.data ? (
          <Spin />
        ) : contacts.data.rows.length === 0 ? (
          <Empty />
        ) : (
          <>
            {contacts.data.rows.map(({ id, name, brand, sessions, last, region, preview, agentName }) => {
              const display = id.startsWith('g:') ? t.guest + ' · ' + (name || id.slice(2, 10)) : name || bareId(id)
              return (
                <article className="desk-contact" key={last.id}>
                  <Face name={display} />
                  <div>
                    <b>{display}</b>
                    <small>
                      {id.startsWith('g:') ? t.guest : bareId(id)} · {[brand, region, last.language].filter(Boolean).join(' · ')}
                    </small>
                  </div>
                  <div className="desk-contact-preview">
                    {preview || statusLabel(last.state, t)}
                    <small>
                      {agentName && agentName + ' · '}
                      {statusLabel(last.state, t)} · {tr('sessions', { count: sessions })} · {timestamp(last.updatedAt, locale)}
                    </small>
                  </div>
                  <Button size="small" onClick={() => inspect(last.id)}>
                    {tr('openConversation')}
                  </Button>
                </article>
              )
            })}
            {contacts.data.more && (
              <Button type="link" loading={contacts.loading} onClick={() => setPages((p) => p + 1)}>
                {t.more}
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
