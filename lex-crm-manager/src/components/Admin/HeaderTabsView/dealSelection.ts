export function rememberDealTab(targets: Map<string, string>, tabs: readonly string[], path: string, search: string) {
  for (const key of targets.keys()) {
    if (!tabs.includes(key)) targets.delete(key)
  }

  const detail = /^(\/order\/(?:close|list|position))\/view\/[1-9]\d*(?:,[1-9]\d*)*$/.exec(path)
  if (!detail) {
    targets.delete(path)
    return
  }

  const tab = tabs.includes(path) ? path : detail[1]
  if (!tabs.includes(tab)) return
  const dealId = new URLSearchParams(search).get('dealId')
  if (dealId && /^[1-9]\d*$/.test(dealId)) targets.set(tab, `${path}?dealId=${dealId}`)
  else targets.delete(tab)
}
