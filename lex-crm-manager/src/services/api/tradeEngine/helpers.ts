import { getAccountGroupPageList } from '@/services/api/tradeCore/accountGroup'
import { getSymbolPageList } from '@/services/api/tradeCore/symbol'
import { getSymbolGroupTree } from '@/services/api/tradeCore/symbolGroup'
import type { WildcardTreeNode } from '@/utils/wildcard'

import type { PendingBackendCheckResult, TradeEngineErrorShape } from './types'

export function isPendingBackendResponse(res: TradeEngineErrorShape | undefined | null): PendingBackendCheckResult {
  if (!res || res.success === true) {
    return { pendingBackend: false, message: '' }
  }
  const code = res.code ?? res.errorInfo?.code ?? res.errorInfo?.status
  const rawMessage = res.msg || res.message || res.errorInfo?.msg || res.errorInfo?.message || res.errorInfo?.error || ''
  const normalized = String(rawMessage).toLowerCase()
  const is404Like =
    code === 404 ||
    code === 501 ||
    code === 503 ||
    normalized.includes('404') ||
    normalized.includes('not found') ||
    normalized.includes('no static resource') ||
    normalized.includes('no handler found')

  return {
    pendingBackend: is404Like,
    message: rawMessage || (is404Like ? '后端 Wave-3 接口尚未部署（HTTP 404），当前处于只读/待联调状态。' : '请求失败')
  }
}

export function extractTradeEngineError(res: TradeEngineErrorShape | undefined | null, fallback: string): string {
  if (!res) return fallback
  const msg = res.msg || res.message || res.errorInfo?.msg || res.errorInfo?.message || res.errorInfo?.error
  if (msg && msg.trim().length > 0) {
    return msg.trim()
  }
  const code = res.code ?? res.errorInfo?.code ?? res.errorInfo?.status
  if (code === 404) {
    return '后端接口尚未部署（404），本次操作未生效。'
  }
  return fallback
}

const DEFAULT_ACCOUNT_GROUP_TREE: WildcardTreeNode[] = [
  {
    key: 'group:Real',
    label: 'Real',
    path: 'Real',
    children: [
      { key: 'group:Real/Standard', label: 'Standard', path: 'Real/Standard', isLeaf: true },
      { key: 'group:Real/ECN', label: 'ECN', path: 'Real/ECN', isLeaf: true },
      { key: 'group:Real/VIP', label: 'VIP', path: 'Real/VIP', isLeaf: true },
      { key: 'group:Real/FREE_QUOTE', label: 'FREE_QUOTE', path: 'Real/FREE_QUOTE', isLeaf: true }
    ]
  },
  {
    key: 'group:Demo',
    label: 'Demo',
    path: 'Demo',
    children: [
      { key: 'group:Demo/Standard', label: 'Standard', path: 'Demo/Standard', isLeaf: true },
      { key: 'group:Demo/ECN', label: 'ECN', path: 'Demo/ECN', isLeaf: true }
    ]
  }
]

const DEFAULT_SYMBOL_TREE: WildcardTreeNode[] = [
  {
    key: 'sym:Forex',
    label: 'Forex',
    path: 'Forex',
    children: [
      { key: 'sym:Forex/EURUSD', label: 'EURUSD', path: 'Forex/EURUSD', isLeaf: true },
      { key: 'sym:Forex/GBPUSD', label: 'GBPUSD', path: 'Forex/GBPUSD', isLeaf: true },
      { key: 'sym:Forex/USDJPY', label: 'USDJPY', path: 'Forex/USDJPY', isLeaf: true },
      { key: 'sym:Forex/GBPCHF', label: 'GBPCHF', path: 'Forex/GBPCHF', isLeaf: true }
    ]
  },
  {
    key: 'sym:Metals',
    label: 'Metals',
    path: 'Metals',
    children: [
      { key: 'sym:Metals/XAUUSD', label: 'XAUUSD', path: 'Metals/XAUUSD', isLeaf: true },
      { key: 'sym:Metals/XAGUSD', label: 'XAGUSD', path: 'Metals/XAGUSD', isLeaf: true }
    ]
  },
  {
    key: 'sym:Cryptos',
    label: 'Cryptos',
    path: 'Cryptos',
    children: [
      { key: 'sym:Cryptos/BTCUSD', label: 'BTCUSD', path: 'Cryptos/BTCUSD', isLeaf: true },
      { key: 'sym:Cryptos/ETHUSD', label: 'ETHUSD', path: 'Cryptos/ETHUSD', isLeaf: true }
    ]
  },
  {
    key: 'sym:Energy',
    label: 'Energy',
    path: 'Energy',
    children: [
      { key: 'sym:Energy/WTI', label: 'WTI', path: 'Energy/WTI', isLeaf: true },
      { key: 'sym:Energy/BRENT', label: 'BRENT', path: 'Energy/BRENT', isLeaf: true }
    ]
  },
  {
    key: 'sym:Indices',
    label: 'Indices',
    path: 'Indices',
    children: [
      { key: 'sym:Indices/US500', label: 'US500', path: 'Indices/US500', isLeaf: true },
      { key: 'sym:Indices/NAS100', label: 'NAS100', path: 'Indices/NAS100', isLeaf: true }
    ]
  }
]

function insertPathIntoTree(roots: WildcardTreeNode[], rawPath: string, keyPrefix: string): void {
  const segments = rawPath
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
  if (segments.length === 0) return

  let currentLevel = roots
  let accPath = ''

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i]
    accPath = accPath ? `${accPath}/${seg}` : seg
    const isLeaf = i === segments.length - 1
    let node = currentLevel.find((item) => item.path === accPath)
    if (!node) {
      node = isLeaf
        ? {
            key: `${keyPrefix}:${accPath}`,
            label: seg,
            path: accPath,
            isLeaf: true
          }
        : {
            key: `${keyPrefix}:${accPath}`,
            label: seg,
            path: accPath,
            children: []
          }
      currentLevel.push(node)
    } else if (!isLeaf && !node.children) {
      node.isLeaf = false
      node.children = []
    }
    if (!isLeaf && node.children) {
      currentLevel = node.children
    }
  }
}

export async function fetchAccountGroupWildcardTree(): Promise<WildcardTreeNode[]> {
  try {
    const res = await getAccountGroupPageList({ current: 1, size: 500 })
    const records = res?.data?.records
    if (res?.success && Array.isArray(records) && records.length > 0) {
      const roots: WildcardTreeNode[] = []
      for (const rec of records) {
        const prefix = rec.isSimulate ? 'Demo' : 'Real'
        const rawCode = String(rec.groupCode || rec.groupName || '').trim()
        if (!rawCode) continue
        const fullPath = rawCode.includes('/') ? rawCode : `${prefix}/${rawCode}`
        insertPathIntoTree(roots, fullPath, 'group')
      }
      if (roots.length > 0) return roots
    }
  } catch {
    // Graceful fallback to baseline tree when accountGroup API is unreachable
  }
  return DEFAULT_ACCOUNT_GROUP_TREE
}

export async function fetchSymbolWildcardTree(): Promise<WildcardTreeNode[]> {
  try {
    const [groupRes, symbolRes] = await Promise.all([getSymbolGroupTree({}), getSymbolPageList({ current: 1, size: 1000 })])
    const groupNameById = new Map<string, string>()

    const walkGroups = (items: SymbolGroup.SymbolGroupTreeItem[] | undefined, parentPath: string) => {
      if (!Array.isArray(items)) return
      for (const g of items) {
        const name = String(g.title || '').trim()
        if (!name) continue
        const nextPath = parentPath ? `${parentPath}/${name}` : name
        if (g.id !== undefined && g.id !== null) {
          groupNameById.set(String(g.id), nextPath)
        }
        if (Array.isArray(g.children) && g.children.length > 0) {
          walkGroups(g.children, nextPath)
        }
      }
    }

    if (groupRes?.success && Array.isArray(groupRes.data)) {
      walkGroups(groupRes.data, '')
    }

    const symbolRecords = symbolRes?.data?.records
    if (symbolRes?.success && Array.isArray(symbolRecords) && symbolRecords.length > 0) {
      const roots: WildcardTreeNode[] = []
      for (const item of symbolRecords) {
        const code = String(item.symbol || '').trim()
        if (!code) continue
        const category =
          (item.symbolGroupId !== undefined && item.symbolGroupId !== null ? groupNameById.get(String(item.symbolGroupId)) : undefined) ||
          String(item.classify || 'Other').trim() ||
          'Other'
        insertPathIntoTree(roots, `${category}/${code}`, 'sym')
      }
      if (roots.length > 0) return roots
    }
  } catch {
    // Graceful fallback to baseline symbol tree when symbol API is unreachable
  }
  return DEFAULT_SYMBOL_TREE
}
