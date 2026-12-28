import { FormattedMessage, useAccess } from '@umijs/max'
import { useRef } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import { getEmailChannelList, removeEmailChannel } from '@/services/api/email/emailChannel'
import { push } from '@/utils/navigator'

import { getColumns } from './tableConfig'

type Params = API.PageParams

export default function List() {
  const instanceRef = useRef<Instance>()
  const access = useAccess()
  const canAdd = !!access.canAdmin({ code: 'msg:email:add-channel' })
  const canEdit = !!access.canAdmin({ code: 'msg:email:edit-channel' })

  return (
    <StandardTable
      columns={getColumns(canEdit)}
      showOptionColumn={canEdit}
      tableExtraRender={() =>
        canAdd && (
          <AddButton onClick={() => push('/msg/email/add-channel')}>
            <FormattedMessage id="mt.xinjiantongdao" />
          </AddButton>
        )
      }
      renderEditBtn={(record) => {
        return (
          <a className="!text-primary text-sm font-medium" onClick={() => push(`/msg/email/edit-channel/${record.id}`)}>
            <FormattedMessage id="common.bianji" />
          </a>
        )
      }}
      // ghost
      action={{
        query: (params) => getEmailChannelList(params),
        del: canEdit ? (params) => removeEmailChannel(params) : undefined
      }}
      getInstance={(instance) => (instanceRef.current = instance)}
    />
  )
}
