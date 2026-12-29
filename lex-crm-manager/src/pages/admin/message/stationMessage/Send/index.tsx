import { FormattedMessage } from '@umijs/max'
import { useRef, useState } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import { getMessageSendList, removeMessageSend } from '@/services/api/message/messageSend'

import SendModal from '../../comp/SendModal'
import { getColumns } from './tableConfig'

export default function List() {
  const tableRef = useRef<Instance>(null)
  const [modalInfo, setModalInfo] = useState<MessageSend.MessageSendListItem | null>()
  const reload = () => tableRef.current?.action?.reload?.()

  return (
    <>
      <StandardTable
        columns={getColumns()}
        showOptionColumn
        renderDeleteBtn={(record, _index, _action, button) => (record.status === 'SENDING' ? null : button)}
        tableExtraRender={() => (
          <AddButton
            onClick={() => {
              setModalInfo(null)
            }}
          >
            <FormattedMessage id="mt.xinzhenggonggao" />
          </AddButton>
        )}
        renderEditBtn={(record) => {
          return (
            <a
              className="!text-primary text-sm font-medium"
              onClick={() => {
                setModalInfo(record)
              }}
            >
              <FormattedMessage id="common.chakan" />
            </a>
          )
        }}
        // ghost
        action={{
          query: (params) => getMessageSendList(params),
          del: (params) => removeMessageSend(params)
        }}
        ref={tableRef}
      />
      {modalInfo !== undefined && (
        <SendModal channel="station-msg" info={modalInfo} reload={reload} onClose={() => setModalInfo(undefined)} />
      )}
    </>
  )
}
