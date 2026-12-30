import { Alert, Checkbox, Input, message, Modal } from 'antd'
import React, { useState } from 'react'

import { accessDenied } from '../../../../../../packages/im/client'
import { useDeskText } from './language'
import { saveFaq } from './service'

type Props = { brand: string; language: string; question: string; answer: string; close: () => void; verify: () => void }

function scrub(text: string) {
  return text.replace(/\S+@\S+|https?:\/\/\S+|\b[a-z0-9_-]{16,}\b|\d{4,}/gi, '****')
}

export function KnowledgeDraft({ brand, language, question, answer, close, verify }: Props) {
  const tr = useDeskText()

  const [title, setTitle] = useState(() => scrub(question).slice(0, 255))
  const [response, setResponse] = useState(() => scrub(answer).slice(0, 4000))
  const [reviewed, review] = useState(false)
  const [busy, setBusy] = useState(false)
  async function save() {
    if (busy || !reviewed) return
    setBusy(true)
    try {
      await saveFaq({ brand, language, question: title.trim(), answer: response.trim(), revision: 0, published: false })
      message.success(tr('draftSaved'))
      close()
    } catch (e) {
      if (accessDenied(e)) verify()
      message.error(tr('saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title={tr('extractKnowledge')}
      onCancel={close}
      onOk={save}
      okText={tr('saveDraft')}
      confirmLoading={busy}
      okButtonProps={{ disabled: !reviewed || !title.trim() || !response.trim() }}
    >
      <Alert showIcon type="warning" message={tr('redactHint')} />
      <p>
        {brand} · {language}
      </p>
      <Input
        maxLength={255}
        value={title}
        onChange={(e) => {
          setTitle(e.target.value)
          review(false)
        }}
      />
      <Input.TextArea
        rows={6}
        style={{ margin: '12px 0' }}
        maxLength={4000}
        value={response}
        onChange={(e) => {
          setResponse(e.target.value)
          review(false)
        }}
      />
      <Checkbox checked={reviewed} onChange={(e) => review(e.target.checked)}>
        {tr('reviewed')}
      </Checkbox>
    </Modal>
  )
}
