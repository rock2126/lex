import { FormattedMessage, useAccess, useIntl } from '@umijs/max'
import { Button, Space } from 'antd'
import { useRef, useState } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { IconFontButton } from '@/components/Base/Button'
import { getEmailTemplateList, removeEmailTemplate } from '@/services/api/email/emailTemplate'
import { push } from '@/utils/navigator'

import HeaderFooterModal from './HeaderFooterModal'
import { getColumns } from './tableConfig'

export default function List() {
  const instanceRef = useRef<Instance>()
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const access = useAccess()
  const canAdd = !!access.canAdmin({ code: 'msg:email:add-template' })
  const canEdit = !!access.canAdmin({ code: 'msg:email:edit-template' })
  const [headerFooterOpen, setHeaderFooterOpen] = useState(false)

  return (
    <>
      <StandardTable
        columns={getColumns(canEdit)}
        showOptionColumn={canEdit}
        tableExtraRender={() => (
          <Space>
            {canEdit && (
              <Button style={{ height: 36 }} onClick={() => setHeaderFooterOpen(true)}>
                {isZh ? '配置邮件头尾' : 'Header & Footer'}
              </Button>
            )}
            {canAdd && (
              <IconFontButton
                icon="moban"
                style={{ paddingLeft: 20, paddingRight: 20, height: 36 }}
                type="primary"
                onClick={() => push('/msg/email/add-template')}
              >
                <FormattedMessage id="mt.xinjianmoban" />
              </IconFontButton>
            )}
          </Space>
        )}
        renderEditBtn={(record) => {
          return (
            <a className="!text-primary text-sm font-medium" onClick={() => push(`/msg/email/edit-template/${record.id}`)}>
              <FormattedMessage id="common.bianji" />
            </a>
          )
        }}
        action={{
          query: (params) => getEmailTemplateList(params),
          del: canEdit ? (params) => removeEmailTemplate(params) : undefined
        }}
        getInstance={(instance) => (instanceRef.current = instance)}
      />
      <HeaderFooterModal open={headerFooterOpen} onClose={() => setHeaderFooterOpen(false)} />
    </>
  )
}
