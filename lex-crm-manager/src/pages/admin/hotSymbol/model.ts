import type { HotSymbolItem } from '@/services/api/tradeCore/hotSymbol'

export const DEFAULT_GUEST_GROUP_PATH = 'Real/FREE_QUOTE'

export function filterHotSymbolsForAccountGroup(
  hotSymbols: readonly HotSymbolItem[],
  groupAllowedSymbols: readonly string[]
): HotSymbolItem[] {
  const allowedSet = new Set(groupAllowedSymbols.map((s) => s.trim().toUpperCase()).filter(Boolean))
  return hotSymbols.filter((item) => allowedSet.has(item.symbol.trim().toUpperCase()))
}

export function reorderHotSymbols(list: readonly HotSymbolItem[], fromIndex: number, toIndex: number): HotSymbolItem[] {
  if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) {
    return [...list]
  }
  const copy = [...list]
  const [moved] = copy.splice(fromIndex, 1)
  copy.splice(toIndex, 0, moved)
  return copy.map((item, idx) => ({
    ...item,
    sortOrder: idx + 1
  }))
}

export function resolveEffectiveGuestGroup(configuredPath?: string | null): {
  groupPath: string
  isFallbackDefault: boolean
} {
  const trimmed = (configuredPath || '').trim()
  if (!trimmed) {
    return { groupPath: DEFAULT_GUEST_GROUP_PATH, isFallbackDefault: true }
  }
  return { groupPath: trimmed, isFallbackDefault: false }
}
