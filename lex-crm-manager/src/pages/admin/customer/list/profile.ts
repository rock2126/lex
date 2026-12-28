import Big from 'big.js'

export const displayName = (client: Customer.ListItem) => {
  const kyc = client.kycAuth?.[0]
  const fullName = [client.firstName || kyc?.firstName, client.lastName || kyc?.lastName].filter(Boolean).join(' ')
  return fullName || client.userInfo?.realName || client.userInfo?.name
}

export function exportRows(clients: Customer.ListItem[]) {
  return clients.map((client) => ({
    id: client.id,
    uid: client.userInfo?.account,
    name: displayName(client),
    email: client.userInfo?.email,
    phone: client.userInfo?.phone,
    status: client.closureId ? 2 : client.userInfo?.status,
    clientType: client.clientType,
    source: client.registrationSource,
    tags: client.profile?.tags,
    groupName: client.groupName,
    registeredAt: client.userInfo?.createTime,
    lastLoginTime: client.userInfo?.lastLoginTime,
    lastLoginIp: client.userInfo?.lastLoginIp
  }))
}

export function balances(accounts: User.AccountItem[] = []) {
  const totals = new Map<string, Big>()
  for (const account of accounts) {
    if (account.isSimulate || account.money === undefined || account.money === null) continue
    const currency = account.currencyUnit || ''
    totals.set(currency, (totals.get(currency) || Big(0)).plus(account.money))
  }
  return Array.from(totals, ([code, total]) => [total.toFixed(2), code].filter(Boolean).join(' ')).join(' / ') || '0.00'
}

export function importDraft(source: string): Customer.AddOrUpdateParams | undefined {
  const parsed: unknown = JSON.parse(source)
  const row = Array.isArray(parsed) && parsed.length === 1 ? parsed[0] : parsed
  if (!row || typeof row !== 'object' || Array.isArray(row)) return
  const getText = (value: unknown) => (typeof value === 'string' ? value.trim() : undefined)
  const realName = getText(row.name)
  if (!realName || realName.length > 64) return
  const email = getText(row.email)
  const phone = getText(row.phone)
  const tags: unknown = row.tags ?? []
  if (!Array.isArray(tags) || tags.length > 32 || tags.some((tag) => typeof tag !== 'string' || !tag.trim() || tag.length > 64)) return
  return {
    realName,
    email: email?.includes('*') ? undefined : email,
    phone: phone?.includes('*') ? undefined : phone,
    phoneAreaCode: getText(row.phoneAreaCode),
    profile: { tags }
  }
}
