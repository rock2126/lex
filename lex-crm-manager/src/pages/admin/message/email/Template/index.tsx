import { FormattedMessage, useAccess, useIntl } from '@umijs/max'
import { Space, Typography } from 'antd'
import { useRef } from 'react'

import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { IconFontButton } from '@/components/Base/Button'
import { getEmailTemplateList, removeEmailTemplate } from '@/services/api/email/emailTemplate'
import { push } from '@/utils/navigator'

import { getColumns } from './tableConfig'

export default function List() {
  const instanceRef = useRef<Instance>()
  const intl = useIntl()
  const isZh = intl.locale.startsWith('zh')
  const access = useAccess()
  const canAdd = !!access.canAdmin({ code: 'msg:email:add-template' })
  const canEdit = !!access.canAdmin({ code: 'msg:email:edit-template' })

  return (
    <>
      <StandardTable
        columns={getColumns(canEdit)}
        showOptionColumn={canEdit}
        tableExtraRender={() => (
          <Space>
            {canEdit && (
              <Typography.Text type="secondary">
                {isZh
                  ? '暂不支持全局邮件头尾，请在各模板中设置。'
                  : 'Global headers and footers are unavailable. Set them in each template.'}
              </Typography.Text>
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
    </>
  )
}
