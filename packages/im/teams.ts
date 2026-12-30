export const supportTeams = [
  { id: 'deposit', color: 'blue', cn: '资金支持组', tw: '資金支持組', en: 'Funds support' },
  { id: 'trading', color: 'purple', cn: '交易支持组', tw: '交易支持組', en: 'Trading support' },
  { id: 'general', color: 'green', cn: '综合客服组', tw: '綜合客服組', en: 'General support' },
  { id: 'review', color: 'orange', cn: '账户审核组', tw: '帳戶審核組', en: 'Account review' }
] as const

const translated: Record<string, Record<(typeof supportTeams)[number]['id'], string>> = {
  'ja-JP': { deposit: '入出金サポート', trading: '取引サポート', general: '総合サポート', review: '口座審査' },
  'vi-VN': { deposit: 'Hỗ trợ nạp và rút tiền', trading: 'Hỗ trợ giao dịch', general: 'Hỗ trợ chung', review: 'Xét duyệt tài khoản' },
  'id-ID': { deposit: 'Dukungan dana', trading: 'Dukungan perdagangan', general: 'Dukungan umum', review: 'Peninjauan akun' },
  'th-TH': { deposit: 'ฝ่ายฝากถอนเงิน', trading: 'ฝ่ายสนับสนุนการซื้อขาย', general: 'ฝ่ายบริการทั่วไป', review: 'ฝ่ายตรวจสอบบัญชี' },
  'ms-MY': { deposit: 'Sokongan dana', trading: 'Sokongan dagangan', general: 'Sokongan am', review: 'Semakan akaun' }
}

export function teamLabel(id: string, locale: string | boolean) {
  const team = supportTeams.find((item) => item.id === id)
  if (!team) return id
  if (typeof locale === 'boolean') return locale ? team.cn : team.en
  if (locale === 'zh-TW') return team.tw
  return locale.startsWith('zh') ? team.cn : translated[locale]?.[team.id] || team.en
}
