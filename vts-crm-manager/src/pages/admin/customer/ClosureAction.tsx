import { useIntl } from '@umijs/max'
import { Popconfirm } from 'antd'
import { useRef } from 'react'

import { changeClosure, type ClosureAction } from '@/services/api/crm/closure'
import { removeAccount } from '@/services/api/tradeCore/account'
import { message } from '@/utils/message'

const labels = {
  REQUEST: ['申请注销', '申請註銷', 'Request closure'],
  REVOKE: ['撤销注销', '撤銷註銷', 'Revoke request'],
  COMPLETE: ['确认注销', '確認註銷', 'Complete closure'],
  ACCOUNT: ['注销交易账户', '註銷交易帳戶', 'Close account']
}
const notes = {
  REQUEST: [
    '7 天内可撤销。期间客户仍可登录，但不能新开交易账户。',
    '7 天內可撤銷。期間客戶仍可登入，但不能新開交易帳戶。',
    'The customer can sign in but cannot open new accounts during the seven-day revocation period.'
  ],
  REVOKE: ['撤销后恢复原有开户资格。期限至', '撤銷後恢復原有開戶資格。期限至', 'Restore previous account eligibility. Deadline'],
  COMPLETE: [
    '请先停用模拟账户。注销将关闭客户及其模拟账户并保留历史，无法撤销。到期时间',
    '請先停用模擬帳戶。註銷將關閉客戶及其模擬帳戶並保留歷史，無法撤銷。到期時間',
    'Disable demo accounts first. Closure permanently retires the customer and demo accounts, retaining history. Deadline'
  ],
  ACCOUNT: [
    '须无未完成订单和待审资金，真实账户余额须为零。确认后不可恢复。',
    '須無未完成訂單和待審資金，真實帳戶餘額須為零。確認後不可恢復。',
    'Resolve all orders and pending payments first. Live accounts must have zero balance. This cannot be undone.'
  ]
}
type Props = { reload: () => void } & ({ client: Customer.ListItem } | { account: Account.AccountPageListItem })
export default function ClosureButton(props: Props) {
  const { locale, formatMessage } = useIntl()
  const busy = useRef(false)
  const client = 'client' in props ? props.client : undefined
  const id = 'account' in props ? props.account.id : props.client.id
  if (!id) return null
  if ('account' in props && props.account.status !== 'DISABLED') return null
  const action: ClosureAction | 'ACCOUNT' = !client ? 'ACCOUNT' : !client.closureId ? 'REQUEST' : client.closureDue ? 'COMPLETE' : 'REVOKE'
  const lang = locale.startsWith('en') ? 2 : locale === 'zh-TW' ? 1 : 0
  return (
    <Popconfirm
      title={labels[action][lang] + ' #' + id + '?'}
      description={
        <div style={{ maxWidth: 280 }}>
          {notes[action][lang]} {client?.closureDeadline}
        </div>
      }
      onConfirm={async () => {
        if (busy.current) return
        busy.current = true
        try {
          const result = action === 'ACCOUNT' ? await removeAccount({ id }) : await changeClosure(id, action, client?.closureId)
          if (result?.success) message.info(formatMessage({ id: 'common.opSuccess' }))
        } finally {
          busy.current = false
          props.reload()
        }
      }}
    >
      <a style={{ color: action === 'REVOKE' ? undefined : '#c53936' }}>{labels[action][lang]}</a>
    </Popconfirm>
  )
}
