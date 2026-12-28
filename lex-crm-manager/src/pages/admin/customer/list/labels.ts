import { useIntl } from '@umijs/max'

const messages = {
  importError: [
    '请选择包含一位客户姓名的 JSON 文件，最大 1 MB。',
    '請選擇包含一位客戶姓名的 JSON 檔案，最大 1 MB。',
    'Choose a JSON file with one named client, up to 1 MB.'
  ],
  importTitle: ['导入单个客户资料', '匯入單一客戶資料', 'Import one client profile'],
  pending: ['注销中', '註銷中', 'Pending closure'],
  tags: ['客户标签', '客戶標籤', 'Client tags'],
  type: ['客户类型', '客戶類型', 'Client type'],
  personal: ['个人', '個人', 'Individual'],
  organization: ['机构', '機構', 'Organization'],
  fund: ['基金', '基金', 'Fund'],
  source: ['注册来源', '註冊來源', 'Registration source'],
  contact: ['首选联系方式', '首選聯絡方式', 'Preferred contact'],
  wechat: ['微信', '微信', 'WeChat'],
  none: ['无', '無', 'None'],
  uninterested: ['不感兴趣', '不感興趣', 'Not interested'],
  consulting: ['咨询中', '諮詢中', 'In discussion'],
  active: ['活跃', '活躍', 'Active'],
  inactive: ['不活跃', '不活躍', 'Inactive'],
  lost: ['已流失', '已流失', 'Lost'],
  id: ['客户 ID', '客戶 ID', 'Client ID'],
  search: [
    '交易账户 ID / 客户 ID / UID / 手机 / 邮箱 / 姓名',
    '交易帳戶 ID / 客戶 ID / UID / 手機 / 郵箱 / 姓名',
    'Account ID / Client ID / UID / Phone / Email / Name'
  ],
  visit: ['最近访问时间', '最近訪問時間', 'Last visit'],
  region: ['登录地区', '登入地區', 'Login region'],
  ip: ['最近访问 IP', '最近訪問 IP', 'Last visit IP'],
  birthday: ['生日', '生日', 'Date of birth'],
  sex: ['性别', '性別', 'Gender'],
  male: ['男', '男', 'Male'],
  female: ['女', '女', 'Female'],
  auth: ['身份验证器', '身分驗證器', 'Authenticator'],
  bound: ['已绑定', '已綁定', 'Linked'],
  unbound: ['未绑定', '未綁定', 'Not linked'],
  unlink: ['解绑', '解除綁定', 'Unlink'],
  exportSelected: ['导出已选客户', '匯出已選客戶', 'Export selected clients'],
  disable: [
    '禁用后该客户将无法登录，名下交易账户状态不变。',
    '停用後該客戶將無法登入，名下交易帳戶狀態不變。',
    'The client will be unable to sign in. Trading account statuses will remain unchanged.'
  ],
  today: ['今天', '今天', 'Today'],
  week: ['最近 7 天', '最近 7 天', 'Last 7 days'],
  month: ['最近 1 个月', '最近 1 個月', 'Last month'],
  quarter: ['最近 3 个月', '最近 3 個月', 'Last 3 months'],
  half: ['最近 6 个月', '最近 6 個月', 'Last 6 months'],
  year: ['最近 1 年', '最近 1 年', 'Last year'],
  loadFailed: ['客户资料加载失败', '客戶資料載入失敗', 'Unable to load the client profile'],
  reset: ['恢复默认', '恢復預設', 'Reset'],
  mask: [
    '修改时请填写完整的新号码或邮箱，不能包含 *',
    '修改時請填寫完整的新號碼或郵箱，不能包含 *',
    'Enter a complete replacement number or email without asterisks'
  ],
  maskToggle: ['数据脱敏', '資料脫敏', 'Mask sensitive data'],
  exportJson: ['导出 JSON', '匯出 JSON', 'Export JSON'],
  exportCsv: ['导出 CSV', '匯出 CSV', 'Export CSV'],
  sms: ['短信', '簡訊', 'SMS'],
  im: ['即时聊天', '即時聊天', 'Instant messaging'],
  broker: ['最近关联券商', '最近關聯券商', 'Broker'],
  brokerClientId: ['关联券商客户 ID', '關聯券商客戶 ID', 'Broker client ID'],
  thirdPartyBindings: ['第三方绑定账号', '第三方綁定帳號', 'Third-party bindings'],
  manageTags: ['管理标签', '管理標籤', 'Manage tags'],
  copyClientId: ['复制客户 ID', '複製客戶 ID', 'Copy client ID'],
  clientDetail: ['客户详情', '客戶詳情', 'Client details'],
  closed: ['已注销', '已註銷', 'Closed'],
  manualTagsHint: [
    '支持多选预置标签或手动输入自定义标签（无需自动打标）',
    '支援多選預設標籤或手動輸入自訂標籤',
    'Select preset tags or type custom tags manually'
  ],
  companyName: ['公司名称', '公司名稱', 'Company name'],
  licenseNumber: ['许可证号', '許可證號', 'License number'],
  vatId: ['VAT ID', 'VAT ID', 'VAT ID'],
  emirLei: ['EMIR LEI 编号', 'EMIR LEI 編號', 'EMIR LEI']
}

export function useClientLabel() {
  const { locale } = useIntl()
  const index = locale === 'zh-CN' ? 0 : locale === 'zh-TW' ? 1 : 2
  return (key: keyof typeof messages) => messages[key][index]
}

export function useTagOptions() {
  const label = useClientLabel()
  return (['uninterested', 'consulting', 'active', 'inactive', 'lost'] as const).map((key) => ({
    value: messages[key][0],
    label: label(key)
  }))
}
export function useTypes() {
  const label = useClientLabel()
  return { PERSONAL: label('personal'), ORGANIZATION: label('organization'), FUND: label('fund') }
}
