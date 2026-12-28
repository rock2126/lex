import { FormattedMessage, useAccess } from '@umijs/max'
import { useRef } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { IconFontButton } from '@/components/Base/Button'
import { getMessageTemplateList, removeMessageTemplate } from '@/services/api/message/messageTemplate'
import { push } from '@/utils/navigator'

import { getColumns } from './tableConfig'

type Params = API.PageParams

export default function List() {
  const instanceRef = useRef<Instance>()
  const access = useAccess()
  const canAdd = !!access.canAdmin({ code: 'msg:station-msg:add-template' })
  const canEdit = !!access.canAdmin({ code: 'msg:station-msg:edit-template' })

  return (
    <StandardTable
      columns={getColumns(canEdit)}
      showOptionColumn={canEdit}
      tableExtraRender={() =>
        canAdd && (
          <IconFontButton
            icon="moban"
            style={{ paddingLeft: 20, paddingRight: 20, height: 36 }}
            type="primary"
            onClick={() => push('/msg/station-msg/add-template')}
          >
            <FormattedMessage id="mt.xinjianmoban" />
          </IconFontButton>
        )
      }
      renderEditBtn={(record) => {
        return (
          <a className="!text-primary text-sm font-medium" onClick={() => push(`/msg/station-msg/edit-template/${record.id}`)}>
            <FormattedMessage id="common.bianji" />
          </a>
        )
      }}
      // ghost
      action={{
        query: (params) => getMessageTemplateList(params),
        del: canEdit ? (params) => removeMessageTemplate(params) : undefined
      }}
      getInstance={(instance) => (instanceRef.current = instance)}
    />
  )
}
