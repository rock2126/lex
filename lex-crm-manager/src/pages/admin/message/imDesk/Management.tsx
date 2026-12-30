import { EditOutlined, PlusOutlined, RobotOutlined, SearchOutlined, TeamOutlined } from '@ant-design/icons'
import { useRequest } from 'ahooks'
import { Alert, Button, Empty, Form, Input, message, Modal, Popconfirm, Select, Space, Spin, Switch, Tag } from 'antd'
import React, { useState } from 'react'

import { accessDenied } from '../../../../../../packages/im/client'
import { bareId, Face, LoadError, polling, presenceLabels, teamLabel, validBrand } from './common'
import { useDeskText } from './language'
import { aiEnabled, type Faq, type Folder, getFaqs, getMonitor, type Overview, saveFaq, setAiEnabled, setQueueMember } from './service'
import Team from './Team'
type Manage = { revision: number; verify: () => void }
const languages = ['en-US', 'zh-CN', 'zh-TW', 'ja-JP', 'vi-VN', 'th-TH', 'ms-MY', 'id-ID'].map((value) => ({ label: value, value }))

export function Monitor({
  locale,
  stats,
  inspect,
  verify,
  open,
  configure,
  revision
}: {
  locale: string
  inspect: (id: string) => void
  verify: () => void
  stats?: Overview
  open: (folder: Folder) => void
  configure: (brand?: string, agentId?: string) => void
  revision: number
}) {
  const tr = useDeskText()

  const monitor = useRequest(getMonitor, {
    ...polling,
    pollingInterval: 15000,
    refreshDeps: [revision],
    onError(e) {
      if (accessDenied(e)) verify()
    }
  })
  const [today, setToday] = useState(true)
  const trend = today ? stats?.hourly || stats?.trend.slice(-1) : stats?.trend
  const max = Math.max(1, ...(trend?.flatMap((day) => [day.received, day.closed]) ?? []))
  const solved = { yes: tr('resolved'), no: tr('unresolved'), soon: tr('undecided') }
  const cards: { title: string; value?: number | string; folder: Folder }[] = [
    { title: tr('active'), value: stats?.all, folder: 'all' },
    { title: tr('waiting'), value: stats?.waiting, folder: 'waiting' },
    { title: tr('unanswered'), value: stats?.unanswered, folder: 'unanswered' },
    { title: tr('overdue'), value: stats?.overdue, folder: 'overdue' },
    {
      title: tr('satisfaction'),
      value: stats && Number(stats.ratings) ? Math.round((Number(stats.satisfied) / Number(stats.ratings)) * 100) + '%' : '–',
      folder: 'rated'
    }
  ]
  return (
    <section className="desk-page">
      <header className="desk-heading">
        <h2>{tr('overview')}</h2>
        <Button onClick={() => configure()}>{tr('assignment')}</Button>
      </header>
      <div className="desk-metrics">
        {cards.map(({ title, value, folder }) => (
          <button type="button" key={title} onClick={() => open(folder)}>
            {title}
            <strong>{value ?? '–'}</strong>
          </button>
        ))}
      </div>
      {monitor.error && <LoadError retry={monitor.refresh} />}
      <section className="desk-card">
        <div className="desk-filters">
          <h3>{tr('trend')} (UTC)</h3>
          <Select
            value={today ? 'today' : 'week'}
            aria-label={tr('period')}
            options={[
              { value: 'today', label: tr('today') },
              { value: 'week', label: tr('week') }
            ]}
            onChange={(period) => setToday(period === 'today')}
          />
        </div>
        <Tag color="blue">{tr('received')}</Tag>
        <Tag color="green">{tr('closed')}</Tag>
        <div className="desk-trend">
          {trend?.map((day) => (
            <div key={day.day} title={day.day}>
              <small>
                {day.received} / {day.closed}
              </small>
              <div>
                <i style={{ height: (day.received / max) * 100 + '%' }} />
                <i style={{ height: (day.closed / max) * 100 + '%' }} />
              </div>
              <small>{today && stats?.hourly ? day.day + ':00' : day.day.slice(-5)}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="desk-card">
        <h3>{tr('alerts')}</h3>
        {!monitor.error &&
          monitor.data?.alerts.map((row) => (
            <div className="desk-contact" key={row.sessionId}>
              <div>
                <b>{row.customerName}</b>
              </div>
              <Tag color="orange">
                {Math.max(0, Math.floor((Date.now() - Number(row.waitingSince)) / 60000))} {tr('minutes')}
              </Tag>
              <Button size="small" onClick={() => inspect(row.sessionId)}>
                {tr('openConversation')}
              </Button>
            </div>
          ))}
        {!monitor.error && monitor.data?.alerts.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
      </section>
      <section className="desk-card">
        <h3>{tr('load')}</h3>
        {!stats ? (
          <Spin />
        ) : stats.agents.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <table className="desk-load">
            <thead>
              <tr>
                <th>{tr('owner')}</th>
                <th>{tr('status')}</th>
                <th>{tr('workload')}</th>
                <th>{tr('unanswered')}</th>
                <th>{tr('solvedToday')}</th>
                <th>{tr('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {stats.agents.map((a) => (
                <tr key={a.brand + a.id}>
                  <td>
                    <Space>
                      <Face name={a.name || bareId(a.id)} size={28} />
                      <b>{a.name || bareId(a.id)}</b>
                    </Space>
                  </td>
                  <td>
                    {presenceLabels(tr)[a.status]}
                    <br />
                    <small>{[a.brand, teamLabel(a.team, locale)].filter(Boolean).join(' · ')}</small>
                  </td>
                  <td>
                    <meter value={Number(a.active)} max={Number(a.capacity) || 1} /> {a.active} / {a.capacity}
                  </td>
                  <td>
                    <Tag color={Number(a.unanswered) ? 'orange' : 'green'}>{a.unanswered}</Tag>
                  </td>
                  <td>{a.solved}</td>
                  <td>
                    <Button size="small" onClick={() => configure(a.brand, a.id)}>
                      {tr('capacityEdit')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <div className="desk-card">
        <h3>{tr('customerRatings')}</h3>
        <p>{tr('ratingSummary', { total: stats?.ratings ?? '–', good: stats?.satisfied ?? '–' })}</p>
        {!monitor.error &&
          monitor.data?.ratings.map((row) => (
            <div className="desk-contact" key={row.sessionId}>
              <div>
                <b>{row.customerName}</b>
                <small>{[solved[row.solved], row.comment].filter(Boolean).join(' · ')}</small>
              </div>
              <Tag color="orange">{row.score} ★</Tag>
              <Button size="small" onClick={() => inspect(row.sessionId)}>
                {tr('viewChat')}
              </Button>
            </div>
          ))}
        <Button onClick={() => open('rated')}>{tr('viewRated')}</Button>
      </div>
    </section>
  )
}

export function Knowledge({
  resolved,
  supervisor,
  locale,
  revision,
  verify
}: Manage & { resolved: () => void; supervisor: boolean; locale: string }) {
  const tr = useDeskText()

  const [keyword, search] = useState('')
  const [language, setLanguage] = useState('')
  const [status, setStatus] = useState('all')
  const [editor, edit] = useState<Faq>()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [brand, setBrand] = useState('default')
  const faqs = useRequest(getFaqs, {
    ...polling,
    pollingInterval: 15000,
    refreshDeps: [revision],
    onError(e) {
      if (accessDenied(e)) {
        verify()
        edit(undefined)
      }
    }
  })
  const rows = faqs.data?.filter(
    (f) =>
      (!language || f.language === language) &&
      (status === 'all' || (status === 'published') === f.published) &&
      (f.question + ' ' + f.answer + ' ' + f.brand).toLowerCase().includes(keyword.trim().toLowerCase())
  )
  async function save(entry = editor) {
    if (!entry || saving || !supervisor) return
    setSaving(true)
    try {
      await saveFaq({ ...entry, question: entry.question.trim(), answer: entry.answer.trim(), brand: entry.brand.trim() })
      edit(undefined)
      faqs.refresh()
      message.success(tr('knowledgeSaved'))
    } catch (e) {
      if (accessDenied(e)) {
        verify()
        edit(undefined)
      } else if (editor) setFailed(true)
      else message.error(tr('updateFailed'))
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className="desk-page">
      <header className="desk-heading">
        <h2>{tr('knowledge')}</h2>
        {supervisor && <Button onClick={resolved}>{tr('fromResolved')}</Button>}
        {supervisor && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setFailed(false)
              edit({ brand, language: language || locale, question: '', answer: '', published: false, revision: 0 })
            }}
          >
            {tr('newAnswer')}
          </Button>
        )}
      </header>
      {supervisor && <BrandSettings brand={brand} select={setBrand} revision={revision} verify={verify} />}
      <div className="desk-card">
        <div className="desk-filters">
          <h3>
            {tr('faq')} · {rows?.length ?? '–'}
          </h3>
          <Input
            allowClear
            value={keyword}
            prefix={<SearchOutlined />}
            onChange={(e) => search(e.target.value)}
            placeholder={tr('searchFaq')}
          />
          {supervisor && (
            <Select
              aria-label={tr('publication')}
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: tr('allStatuses') },
                { value: 'published', label: tr('published') },
                { value: 'draft', label: tr('draft') }
              ]}
            />
          )}
          <Select
            aria-label={tr('language')}
            value={language}
            onChange={setLanguage}
            options={[{ value: '', label: tr('allLanguages') }, ...languages]}
          />
        </div>
        {faqs.error ? (
          <LoadError retry={faqs.refresh} />
        ) : !rows ? (
          <Spin />
        ) : !rows.length ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          rows.map((f) => (
            <article className="desk-article" key={f.id}>
              <details>
                <summary>{f.question}</summary>
                <p>{f.answer}</p>
              </details>
              <div className="desk-tags">
                <Tag>{f.brand}</Tag>
                <Tag>{f.language}</Tag>
                <Tag color={f.published ? 'green' : 'orange'}>{f.published ? tr('published') : tr('draft')}</Tag>
                {supervisor && (
                  <Button
                    size="small"
                    type="text"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setFailed(false)
                      edit(f)
                    }}
                  >
                    {tr('edit')}
                  </Button>
                )}
                {supervisor && (
                  <Popconfirm
                    title={f.published ? tr('confirmUnpublish') : tr('confirmPublish')}
                    onConfirm={() => save({ ...f, published: !f.published })}
                  >
                    <Button size="small" disabled={saving}>
                      {f.published ? tr('unpublish') : tr('publish')}
                    </Button>
                  </Popconfirm>
                )}
              </div>
            </article>
          ))
        )}
      </div>
      {editor && supervisor && (
        <Modal
          title={editor.id ? tr('editAnswer') : tr('newAnswer')}
          open
          onCancel={() => edit(undefined)}
          onOk={() => save()}
          confirmLoading={saving}
          okText={tr('save')}
          okButtonProps={{ disabled: !validBrand(editor.brand.trim()) || !editor.question.trim() || !editor.answer.trim() }}
          maskClosable={!saving}
        >
          <Form layout="vertical" disabled={saving}>
            <Form.Item label={tr('brand')}>
              <Input
                maxLength={32}
                status={validBrand(editor.brand.trim()) ? undefined : 'error'}
                value={editor.brand}
                onChange={(e) => edit({ ...editor, brand: e.target.value })}
              />
            </Form.Item>
            <Form.Item label={tr('language')}>
              <Select options={languages} value={editor.language} onChange={(value) => edit({ ...editor, language: value })} />
            </Form.Item>
            <Form.Item label={tr('question')}>
              <Input maxLength={255} value={editor.question} onChange={(e) => edit({ ...editor, question: e.target.value })} />
            </Form.Item>
            <Form.Item label={tr('answer')}>
              <Input.TextArea
                rows={5}
                showCount
                maxLength={4000}
                value={editor.answer}
                onChange={(e) => edit({ ...editor, answer: e.target.value })}
              />
            </Form.Item>
            <Space>
              <Switch checked={editor.published} onChange={(published) => edit({ ...editor, published })} />
              {tr('publishToAi')}
            </Space>
          </Form>
          {failed && <Alert type="error" message={tr('knowledgeError')} />}
        </Modal>
      )}
    </section>
  )
}

export function Settings({
  assignment,
  locale,
  revision,
  verify
}: Manage & { assignment?: { brand: string; agentId?: string }; locale: string }) {
  const tr = useDeskText()

  const [brand, setBrand] = useState(assignment?.brand || 'default')
  return (
    <section className="desk-page">
      <header className="desk-heading">
        <h2>{tr('settings')}</h2>
      </header>
      <BrandSettings brand={brand} select={setBrand} revision={revision} verify={verify} queue />
      <Team
        key={brand}
        assignment={assignment?.brand === brand ? assignment : undefined}
        brand={brand}
        locale={locale}
        revision={revision}
        verify={verify}
      />
    </section>
  )
}

type BrandProps = Manage & { brand: string; select: (brand: string) => void; queue?: boolean }
function BrandSettings({ brand, select, revision, verify, queue }: BrandProps) {
  const tr = useDeskText()

  const [input, setInput] = useState(brand)
  const [member, setMember] = useState('')
  const [busy, setBusy] = useState(false)
  const current = useRequest(async () => ({ brand, enabled: await aiEnabled(brand) }), {
    refreshDeps: [brand, revision],
    onError(e) {
      if (accessDenied(e)) verify()
    }
  })
  const active = input.trim() === brand
  const ready = active && current.data?.brand === brand && !current.error && !current.loading && !busy
  const userId = member.trim()
  const allowed = ready && /^\d{1,19}$/.test(userId)
  async function update(action: () => Promise<boolean>) {
    if (!ready) return
    setBusy(true)
    try {
      await action()
      current.refresh()
      setMember('')
      message.success(tr('settingsSaved'))
    } catch (e) {
      if (accessDenied(e)) verify()
      message.error(tr('settingsError'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="desk-card desk-ai">
        <div className="desk-filters">
          <h3>
            <RobotOutlined /> {tr('brandAi')}
          </h3>
          <Input
            aria-label={tr('brand')}
            maxLength={32}
            value={input}
            placeholder={tr('enterBrand')}
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
          />
          <Button
            disabled={busy || active || !validBrand(input.trim())}
            onClick={() => {
              select(input.trim())
              setMember('')
            }}
          >
            {tr('switchBrand')}
          </Button>
        </div>
        {current.error ? (
          <LoadError retry={current.refresh} />
        ) : current.data?.brand === brand ? (
          <Space>
            <Switch checked={current.data.enabled} disabled={!ready} onChange={(enabled) => update(() => setAiEnabled(brand, enabled))} />
            <b>{brand}</b>
            {current.data.enabled ? tr('aiEnabled') : tr('aiDisabled')}
          </Space>
        ) : (
          <Spin />
        )}
      </div>
      {queue && (
        <div className="desk-card">
          <h3>
            <TeamOutlined /> {tr('brandAgents')} · {brand}
          </h3>
          {brand === 'default' ? (
            <p>{tr('publicQueue')}</p>
          ) : (
            <Space wrap>
              <Input
                maxLength={19}
                inputMode="numeric"
                placeholder={tr('agentId')}
                value={member}
                disabled={!active || busy}
                onChange={(e) => setMember(e.target.value)}
              />
              <Button type="primary" disabled={!allowed} onClick={() => update(() => setQueueMember(brand, userId, true))}>
                {tr('addMember')}
              </Button>
              <Popconfirm title={tr('removalWarning')} onConfirm={() => update(() => setQueueMember(brand, userId, false))}>
                <Button danger disabled={!allowed}>
                  {tr('removeMember')}
                </Button>
              </Popconfirm>
            </Space>
          )}
        </div>
      )}
    </>
  )
}
