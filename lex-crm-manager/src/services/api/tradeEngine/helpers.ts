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
    return []
  }
  return []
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

    if (!groupRes?.success || !Array.isArray(groupRes.data)) return []
    walkGroups(groupRes.data, '')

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
    return []
  }
  return []
}
