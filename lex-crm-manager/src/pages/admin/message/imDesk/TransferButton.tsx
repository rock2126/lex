import { SearchOutlined, SwapOutlined } from '@ant-design/icons'
import { useDebounce, useRequest } from 'ahooks'
import { Alert, Button, Empty, Input, message, Modal, Select, Spin } from 'antd'
import React, { useState } from 'react'

import { Face, LoadError, presenceLabels, supportTeams, teamLabel } from './common'
import { type DeskText, useDeskText } from './language'
import { getTransferTargets, type TransferTarget } from './service'

type Props = {
  sessionId: string
  locale: string
  busy: boolean
  currentTeam: string
  teams: string[]
  open: boolean
  setOpen: (open: boolean) => void
  transfer: (target: { agent?: string; team: string }) => Promise<void>
}

export default function TransferButton(props: Props) {
  const tr = useDeskText()
  return (
    <>
      <button type="button" title={tr('transfer')} aria-label={tr('transfer')} disabled={props.busy} onClick={() => props.setOpen(true)}>
        <SwapOutlined />
      </button>
      {props.open && <TransferDialog {...props} />}
    </>
  )
}

function TransferDialog({ sessionId, locale, busy, currentTeam, teams, setOpen, transfer }: Props) {
  const tr = useDeskText()
  const [keyword, setKeyword] = useState('')
  const query = useDebounce(keyword.trim(), { wait: 250 })
  const [chosen, setChosen] = useState<string>()
  const [error, setError] = useState<Parameters<DeskText>[0]>()
  const availableTeams = Array.from(new Set([...supportTeams.map(({ id }) => String(id)), ...teams]))
  const team = chosen ?? (availableTeams.includes(currentTeam) ? currentTeam : 'general')
  const targets = useRequest(() => getTransferTargets(sessionId, query), { refreshDeps: [sessionId, query] })
  const loading = targets.loading || query !== keyword.trim()
  const statuses = presenceLabels(tr)
  async function send(agent?: TransferTarget) {
    if (busy || (agent && (!agent.available || agent.status !== 'online' || loading))) return
    setError(undefined)
    try {
      await transfer({ team, agent: agent?.id })
      setOpen(false)
      message.success(tr('transferred', { name: agent?.name || teamLabel(team, locale) }))
    } catch (e) {
      setError(['INVALID_AGENT', 'AGENT_UNAVAILABLE'].includes((e as Error).message) ? 'agentUnavailable' : 'transferFailed')
      targets.refresh()
    }
  }
  return (
    <Modal
      title={tr('transferChat')}
      open
      onCancel={() => setOpen(false)}
      footer={null}
      width={440}
      closable={!busy}
      keyboard={!busy}
      maskClosable={!busy}
    >
      <div className="desk-transfer">
        <label>{tr('receivingTeam')}</label>
        <Select
          aria-label={tr('receivingTeam')}
          disabled={busy}
          value={team}
          options={availableTeams.map((value) => ({ value, label: teamLabel(value, locale) }))}
          onChange={setChosen}
        />
        <strong>{tr('chooseAgent')}</strong>
        <Input
          allowClear
          maxLength={128}
          disabled={busy}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          prefix={<SearchOutlined />}
          placeholder={tr('searchAgent')}
          aria-label={tr('searchAgent')}
        />
        <div className="desk-targets">
          {loading ? (
            <Spin />
          ) : targets.error ? (
            <LoadError retry={targets.refresh} />
          ) : !targets.data?.length ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={tr('noAgents')} />
          ) : (
            targets.data.map((agent) => (
              <Button
                key={agent.id}
                type="text"
                block
                disabled={busy || !agent.available || agent.status !== 'online'}
                onClick={() => send(agent)}
              >
                <Face name={agent.name || agent.id} size={30} />
                <span title={agent.id}>{agent.name || agent.id}</span>
                <small className="desk-presence" data-status={agent.status}>
                  {statuses[agent.status]} · {agent.active}/{agent.capacity}
                </small>
              </Button>
            ))
          )}
        </div>
        {error && <Alert type="error" showIcon message={tr(error)} />}
        <Button block loading={busy} onClick={() => send()}>
          {tr('queue')}
        </Button>
      </div>
    </Modal>
  )
}
