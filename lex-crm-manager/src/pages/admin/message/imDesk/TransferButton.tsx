import { Alert, Button, message, Modal, Select, Spin, Typography } from 'antd'
import React, { useEffect, useState } from 'react'

import { api } from '../../../../../../packages/im/client'

type TransferTarget = { id: string; name: string }

type Props = {
  sessionId: string
  zh: boolean
  busy: boolean
  transfer: (target: string) => Promise<void>
}

export default function TransferButton({ sessionId, zh, busy, transfer }: Props) {
  const [keyword, setKeyword] = useState<string>()
  const [targets, setTargets] = useState<TransferTarget[]>()
  const [target, setTarget] = useState<string>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (keyword === undefined) return
    let live = true
    const timer = setTimeout(
      () => {
        api<TransferTarget[]>('desk', `sessions/${sessionId}/transfer-targets?keyword=${encodeURIComponent(keyword.trim())}`)
          .then((rows) => {
            if (live) setTargets(rows)
          })
          .catch(() => {
            if (live) setError(zh ? '无法加载坐席列表' : 'Could not load agents')
          })
      },
      keyword ? 250 : 0
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [sessionId, keyword, retry, zh])

  function search(value?: string) {
    setTarget(undefined)
    if (value === keyword && targets) return
    setTargets(undefined)
    setError('')
    setKeyword(value)
  }

  const selected = targets?.find((item) => item.id === target)
  const loading = !targets && !error
  const placeholder = zh ? '搜索坐席姓名或 ID' : 'Search by agent name or ID'

  async function submit() {
    if (!selected || busy) return
    try {
      await transfer(selected.id)
      message.success(zh ? `会话已转交给 ${selected.name}` : `Conversation transferred to ${selected.name}`)
      search()
    } catch (e) {
      setTarget(undefined)
      setTargets(undefined)
      setError(
        (e as Error).message === 'INVALID_AGENT'
          ? zh
            ? '该坐席已不可用，请重新选择'
            : 'This agent is no longer available. Select another agent.'
          : zh
          ? '转交失败，请刷新后重试'
          : 'Transfer failed. Refresh and try again.'
      )
    }
  }

  return (
    <>
      <button type="button" disabled={busy} onClick={() => search('')}>
        {zh ? '转交' : 'Transfer'}
      </button>
      <Modal
        title={zh ? '转交会话' : 'Transfer conversation'}
        open={keyword !== undefined}
        onCancel={() => search()}
        onOk={submit}
        okText={zh ? '确认转交' : 'Confirm transfer'}
        cancelText={zh ? '取消' : 'Cancel'}
        confirmLoading={busy}
        okButtonProps={{ disabled: !selected || busy }}
        cancelButtonProps={{ disabled: busy }}
        closable={!busy}
        keyboard={!busy}
        maskClosable={!busy}
        destroyOnHidden
      >
        <Typography.Paragraph>
          {zh
            ? '接手坐席可以查看完整聊天记录，并在「我的会话」中继续回复。'
            : 'The agent can read the chat history and reply in My conversations.'}
        </Typography.Paragraph>
        <Select
          style={{ width: '100%' }}
          aria-label={placeholder}
          placeholder={placeholder}
          showSearch
          filterOption={false}
          onSearch={search}
          onChange={setTarget}
          value={target}
          disabled={busy}
          loading={loading}
          notFoundContent={loading ? <Spin size="small" /> : error ? null : zh ? '暂无可转交坐席' : 'No eligible agents'}
          options={targets?.map(({ id, name }) => ({ value: id, label: name === id ? id : `${name} · ${id}` }))}
        />
        {error && (
          <Alert
            style={{ marginTop: 12 }}
            type="error"
            showIcon
            message={error}
            action={
              <Button
                size="small"
                onClick={() => {
                  search(keyword)
                  setRetry((n) => n + 1)
                }}
              >
                {zh ? '重试' : 'Retry'}
              </Button>
            }
          />
        )}
      </Modal>
    </>
  )
}
