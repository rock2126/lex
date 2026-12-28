import { useIntl } from '@umijs/max'

const messages = {
  disabled: ['已禁用', '已禁用', 'Disabled'],
  mixed: ['账户类型不同，无法批量操作。', '帳戶類型不同，無法批次操作。', 'Select accounts of the same type.'],
  open: ['新交易账户', '新交易帳戶', 'New trading account'],
  account: ['交易账户', '交易帳戶', 'Trading account'],
  owner: ['客户 ID、姓名或联系方式', '客戶 ID、姓名或聯絡方式', 'Client ID, name or contact'],
  search: ['客户 ID、UID 或名称', '客戶 ID、UID 或名稱', 'Client ID, UID or name'],
  numbers: ['账户 ID，多个用逗号分隔', '帳戶 ID，多個用逗號分隔', 'Account IDs, comma-separated'],
  flat: ['无持仓账户', '無持倉帳戶', 'No open positions'],
  liquidated: ['已强平账户', '已強平帳戶', 'Stopped out'],
  lastStopOut: ['最近强平时间', '最近強平時間', 'Last stop out'],
  lastTrade: ['最近交易时间', '最近交易時間', 'Last trade'],
  min: ['最低余额', '最低餘額', 'Minimum balance'],
  max: ['最高余额', '最高餘額', 'Maximum balance'],
  disable: [
    '确认禁用以下交易账户？禁用后客户将无法登录或交易。',
    '確認禁用以下交易帳戶？禁用後客戶將無法登入或交易。',
    'Disable these accounts? Clients will lose login and trading access.'
  ],
  adjust: ['确认调整余额', '確認調整餘額', 'Confirm balance adjustment'],
  invalid: ['请检查金额及币种小数位', '請檢查金額及幣種小數位', 'Check the amount and currency precision.'],
  readonly: ['该账户当前不可操作', '此帳戶目前無法操作', 'This account is currently read-only.'],
  online: ['在线账户', '線上帳戶', 'Online'],
  marginCall: ['追保账户', '追保帳戶', 'Margin Call'],
  expired: ['已过期', '已過期', 'Expired'],
  closed: ['已注销', '已註銷', 'Closed'],
  advancedFilter: ['高级筛选', '進階篩選', 'Advanced filter'],
  defaultFilter: ['默认筛选器', '預設篩選器', 'Default filter'],
  batchEdit: ['批量修改', '批次修改', 'Batch edit'],
  batchBalance: ['批量余额调整', '批次餘額調整', 'Batch balance'],
  batchEnable: ['批量启用', '批次啟用', 'Batch enable'],
  batchClose: ['批量注销', '批次註銷', 'Batch close'],
  security: ['账户安全', '帳戶安全', 'Security'],
  exposure: ['敞口', '曝險', 'Exposure'],
  systemUser: ['归属系统用户 (000000)', '歸屬系統用戶 (000000)', 'Assign to system user (000000)'],
  masterPassword: ['主密码', '主密碼', 'Master password'],
  investorPassword: ['只读密码', '唯讀密碼', 'Investor password'],
  leverage: ['杠杆', '槓桿', 'Leverage'],
  autoOpenDetail: ['创建成功后自动打开账户详情', '建立成功後自動開啟帳戶詳情', 'Open account detail after creation'],
  resetDefault: ['恢复默认', '恢復預設', 'Reset defaults'],
  accountType: ['账户类型', '帳戶類型', 'Account type'],
  marginLevel: ['保证金水平%', '保證金水平%', 'Margin level %'],
  floatingPnl: ['浮动盈亏', '浮動盈虧', 'Floating PnL'],
  swap: ['隔夜利息', '隔夜利息', 'Swap'],
  commission: ['手续费', '手續費', 'Commission'],
  lastIp: ['最近访问 IP', '最近訪問 IP', 'Last visit IP'],
  modifyPosition: ['修改持仓', '修改持倉', 'Modify position'],
  modifyOrder: ['修改挂单', '修改掛單', 'Modify order']
}

export function useAccountLabels() {
  const { locale } = useIntl()
  const index = locale.startsWith('en') ? 2 : locale === 'zh-TW' ? 1 : 0
  return (key: keyof typeof messages) => messages[key][index]
}
