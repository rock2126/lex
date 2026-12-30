import { useRequest } from 'ahooks'
import { AutoComplete, Button, Empty, Form, Input, InputNumber, message, Modal, Space, Spin, Switch, Tabs, Tag } from 'antd'
import React, { useState } from 'react'

import { accessDenied } from '../../../../../../packages/im/client'
import { publicAgentName } from '../../../../../../packages/im/publicAgentName'
import { SupportBanner } from '../../../../../../packages/im/Support'
import { bareId, Face, LoadError, polling, presenceLabels, supportTeams, teamLabel, timestamp } from './common'
import { auditLabel, useDeskText } from './language'
import { getAudit, getPolicy, getStaff, type Policy, setPolicy, setStaff, type Staff } from './service'

type Props = { assignment?: { agentId?: string }; locale: string; brand: string; revision: number; verify: () => void }

export default function Team(props: Props) {
  const tr = useDeskText()

  return (
    <Tabs
      defaultActiveKey={props.assignment ? 'staff' : 'policy'}
      destroyOnHidden
      items={[
        { key: 'policy', label: tr('policy'), children: <Rules {...props} /> },
        { key: 'staff', label: tr('staff'), children: <Members {...props} /> },
        { key: 'audit', label: tr('audit'), children: <AuditLog {...props} /> }
      ]}
    />
  )
}

function Rules({ locale, brand, revision, verify }: Props) {
  const tr = useDeskText()

  const [preview, show] = useState(false)
  const [form] = Form.useForm<Policy>()
  const policy = useRequest(() => getPolicy(brand), {
    refreshDeps: [revision],
    onError(e) {
      if (accessDenied(e)) verify()
    },
    onSuccess(data) {
      form.setFieldsValue(data)
    }
  })
  const mutation = useRequest(setPolicy, {
    manual: true,
    onSuccess() {
      message.success(tr('policySaved'))
      policy.refresh()
    },
    onError(e) {
      if (accessDenied(e)) verify()
      message.error(tr('policyFailed'))
    }
  })
  if (policy.error) return <LoadError retry={policy.refresh} />
  return (
    <div className="desk-card">
      <Form
        form={form}
        layout="vertical"
        disabled={policy.loading || mutation.loading || !policy.data}
        onFinish={(values) => mutation.run({ ...values, brand })}
      >
        <h3>
          {tr('widget')} · {brand}
        </h3>
        <Form.Item name="title" label={tr('brandName')}>
          <Input maxLength={80} />
        </Form.Item>
        <Form.Item name="greeting" label={tr('greeting')}>
          <Input.TextArea maxLength={500} rows={2} />
        </Form.Item>
        <Form.Item name="hours" label={tr('hours')}>
          <Input maxLength={120} />
        </Form.Item>
        <Space size="large" wrap>
          <Form.Item name="autoAssign" label={tr('autoAssign')} valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="csat" label={tr('inviteRating')} valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="slaMinutes" label={tr('sla')} rules={[{ required: true }]}>
            <InputNumber precision={0} min={1} max={1440} />
          </Form.Item>
        </Space>
        <div>
          <Space wrap>
            <Button type="primary" htmlType="submit" loading={mutation.loading}>
              {tr('saveSettings')}
            </Button>
            <Button onClick={() => show(true)}>{tr('previewWidget')}</Button>
          </Space>
        </div>
      </Form>
      {preview && (
        <Modal open title={tr('widgetPreview')} onCancel={() => show(false)} footer={null}>
          <div className="im-shell desk-preview-widget">
            <SupportBanner
              locale={locale}
              brand={document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content || 'LEX'}
              policy={form.getFieldsValue()}
              online={false}
              onClose={() => show(false)}
            />
          </div>
        </Modal>
      )}
    </div>
  )
}

function Members({ assignment, locale, brand, revision, verify }: Props) {
  const tr = useDeskText()

  const [editor, edit] = useState<Staff>()
  const nickname = editor?.publicName?.trim() || ''
  const invalidName = !!nickname && !publicAgentName(nickname)
  const [requested, setRequested] = useState(assignment?.agentId)
  const staff = useRequest(() => getStaff(brand), {
    ...polling,
    pollingInterval: 15000,
    onSuccess(rows) {
      if (requested) {
        edit(rows.find((row) => bareId(row.id) === bareId(requested)))
        setRequested(undefined)
      }
    },
    refreshDeps: [revision],
    onError(e) {
      if (accessDenied(e)) {
        verify()
        edit(undefined)
      }
    }
  })
  const mutation = useRequest(setStaff, {
    manual: true,
    onSuccess() {
      edit(undefined)
      staff.refresh()
      message.success(tr('agentSaved'))
    },
    onError(e) {
      if (accessDenied(e)) verify()
      message.error(tr('agentFailed'))
    }
  })
  if (staff.error) return <LoadError retry={staff.refresh} />
  return (
    <div className="desk-card">
      <h3>
        {tr('staff')} · {brand}
      </h3>
      {!staff.data ? (
        <Spin />
      ) : staff.data.length === 0 ? (
        <Empty />
      ) : (
        staff.data.map((row) => (
          <div className="desk-contact" key={row.id}>
            <Face name={row.name || bareId(row.id)} />
            <div>
              <b>{row.name || bareId(row.id)}</b>
              <small>
                {bareId(row.id)} · {teamLabel(row.team, locale)}
              </small>
              <small>
                {tr('publicName')} · {row.publicName || tr('defaultPublicName')}
              </small>
            </div>
            <Tag color={row.status === 'online' ? 'green' : 'default'}>{presenceLabels(tr)[row.status]}</Tag>
            <span>
              {tr('loadCount')} {row.active} / {row.capacity}
            </span>
            <Button size="small" onClick={() => edit(row)}>
              {tr('adjust')}
            </Button>
          </div>
        ))
      )}
      {editor && (
        <Modal
          title={editor.name || bareId(editor.id)}
          open
          onCancel={() => edit(undefined)}
          confirmLoading={mutation.loading}
          okText={tr('save')}
          cancelText={tr('cancel')}
          okButtonProps={{ disabled: invalidName || Number(editor.capacity) < Math.max(1, Number(editor.active)) }}
          onOk={() =>
            mutation.run({ brand, id: editor.id, team: editor.team.trim(), publicName: nickname, capacity: Number(editor.capacity) })
          }
        >
          <Form layout="vertical" disabled={mutation.loading}>
            <Form.Item
              label={tr('publicName')}
              extra={tr('publicNameHint')}
              validateStatus={invalidName ? 'error' : undefined}
              help={invalidName ? tr('invalidName') : undefined}
            >
              <Input
                aria-label={tr('publicName')}
                allowClear
                maxLength={32}
                value={editor.publicName || ''}
                placeholder={tr('defaultPublicName')}
                onChange={(e) => edit({ ...editor, publicName: e.target.value })}
              />
            </Form.Item>
            <Form.Item label={tr('teamName')} extra={tr('teamHint')}>
              <AutoComplete
                value={teamLabel(editor.team, locale)}
                options={Array.from(
                  new Set([...supportTeams.map((team) => String(team.id)), ...(staff.data || []).map((row) => row.team).filter(Boolean)])
                ).map((id) => ({ value: teamLabel(id, locale) }))}
                onChange={(value) =>
                  edit({ ...editor, team: supportTeams.find((team) => teamLabel(team.id, locale) === value)?.id || value })
                }
              >
                <Input maxLength={32} />
              </AutoComplete>
            </Form.Item>
            <Form.Item label={tr('capacity')}>
              <InputNumber
                precision={0}
                min={Math.max(1, Number(editor.active))}
                max={100}
                value={Number(editor.capacity)}
                onChange={(capacity) => edit({ ...editor, capacity: capacity ?? 0 })}
              />
            </Form.Item>
          </Form>
        </Modal>
      )}
    </div>
  )
}

function AuditLog({ locale, revision, verify }: Props) {
  const tr = useDeskText()

  const audit = useRequest(getAudit, {
    ...polling,
    pollingInterval: 30000,
    refreshDeps: [revision],
    onError(e) {
      if (accessDenied(e)) verify()
    }
  })
  if (audit.error) return <LoadError retry={audit.refresh} />
  return (
    <div className="desk-card">
      <h3>{tr('recentActivity')}</h3>
      {!audit.data ? (
        <Spin />
      ) : !audit.data.length ? (
        <Empty />
      ) : (
        audit.data.map((row) => (
          <div className="desk-contact" key={row.id}>
            <div>
              <b>{auditLabel(row.action, tr)}</b>
              <small>
                {row.brand} · {row.target}
              </small>
            </div>
            <div>
              {bareId(row.actor)}
              <small>{timestamp(row.createdAt, locale)}</small>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
